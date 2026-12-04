# CONTRACT — договор между полосой A (бэкенд) и полосой B (фронтенд)

Статус: **ЧЕРНОВИК v0.1** (полоса A). Полоса B дописывает раздел 10 «Потребности экранов» и помечает несогласия прямо в тексте как `> B: ...`. После согласования обеих сторон статус меняется на `СОГЛАСОВАН v1.0`, и любые правки идут только через этот файл с записью в журнал изменений в конце.

Источник требований: `SPEC.md`. Правила безопасности: `START_PROMPT.md` §4 (и `CLAUDE.md`, когда появится).

---

## 0. Общие соглашения

- **Клиент:** `@supabase/supabase-js` (браузер и сервер Next.js) с publishable/anon ключом и сессией пользователя. `service_role` ключ во фронтенде не используется нигде, включая серверные компоненты Next.js. Он живёт только в Edge Functions Supabase.
- **Типы:** полоса A генерирует `supabase/database.types.ts` (`supabase gen types typescript`) после каждой миграции. Фронт импортирует типы оттуда и не пишет имена колонок и RPC руками. Если тип не сходится, это повод открыть запрос в `docs/REQUESTS.md`, а не обходить.
- **Время:** все даты `timestamptz`, по сети ISO 8601 с часовым поясом. Фронт отправляет время с офсетом пользователя, показывает в локальном поясе.
- **Идентификаторы:** `uuid` (`gen_random_uuid()`). Последовательных id нет нигде, чтобы порядок создания ничего не выдавал.
- **Языки:** `ru | kk | en`. Бэкенд не возвращает пользовательских текстов, только коды. Исключение: тексты email-уведомлений, их рендерит бэкенд по `profiles.locale`.
- **Аноним** (без сессии) не может ничего: на всех таблицах RLS, у роли `anon` нет `select` ни на одну таблицу и нет `execute` ни на одну функцию.

### 0.1 Формат ошибок

Все RPC при ошибке бросают исключение `P0001` с `message` = **код ошибки** (строка ниже). PostgREST отдаёт это как:

```json
{ "code": "P0001", "message": "DRAW_IMPOSSIBLE", "details": "...", "hint": "remove_exclusions" }
```

Фронт показывает перевод `errors.<message>`; неизвестный код → `errors.UNKNOWN`. `details` машиночитаем (имя поля, число), в UI напрямую не выводится.

| Код | Когда |
|---|---|
| `NOT_AUTHENTICATED` | нет сессии (на практике PostgREST сам вернёт 401 / `42501`; фронт трактует оба одинаково) |
| `VALIDATION_FAILED` | неверный ввод; `details` = имя поля (`name`, `budget_amount`, `draw_at`, `exchange_at`, `body`, …) |
| `NOT_FOUND` | объекта нет **или нет доступа** (не различаем, чтобы не подтверждать существование) |
| `NOT_MEMBER` | пользователь не участник группы |
| `NOT_ORGANIZER` | действие только для организатора |
| `INVITE_INVALID` | код приглашения не найден |
| `JOIN_CLOSED` | жеребьёвка уже проведена, вступить нельзя |
| `GROUP_LOCKED` | действие доступно только до жеребьёвки (исключения, удаление участника, смена даты жеребьёвки) |
| `TOO_FEW_MEMBERS` | для жеребьёвки нужно ≥ 3 активных участника; `details` = текущее число |
| `DRAW_ALREADY_DONE` | повторный запуск жеребьёвки; пары не меняются |
| `DRAW_IMPOSSIBLE` | с текущими исключениями распределения нет; `hint` = `remove_exclusions`; ничего не сохранено |
| `NO_ASSIGNMENT` | у пользователя нет активной пары в этой группе |
| `REVEAL_NOT_YET` | раскрытие раньше `exchange_at` |
| `ALREADY_REVEALED` | пара уже раскрыта (раскрытие необратимо) |
| `OWNER_MUST_TRANSFER` | организатор пытается выйти или удалить аккаунт; `details` = JSON-массив `group_id` |
| `CANNOT_REMOVE_SELF` | организатор пытается исключить себя |
| `RATE_LIMITED` | слишком частые сообщения (> 20 за минуту в одном чате) |

---

## 1. Сущности (схема `public`)

Комментарий «видят» описывает RLS на **чтение**. Запись везде, где не сказано иное, только через RPC (раздел 3).

### 1.1 `profiles` — профиль пользователя
| Поле | Тип | Примечание |
|---|---|---|
| `id` | uuid PK | = `auth.users.id` |
| `display_name` | text | 1–50 символов после trim |
| `avatar_url` | text null | публичный URL из Storage bucket `avatars` |
| `locale` | text | `ru \| kk \| en`, по умолчанию из браузера при первом входе |
| `created_at` | timestamptz | |

- Видят: сам пользователь и те, с кем он состоит хотя бы в одной общей группе.
- Пишет: только сам пользователь, прямым `update` (`display_name`, `avatar_url`, `locale`). `insert` делает триггер на `auth.users`.
- **Email в `public` не хранится.** Он есть только в `auth.users` и другим пользователям недоступен никак.

### 1.2 `groups` — группа обмена
| Поле | Тип | Примечание |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | 1–80 |
| `budget_amount` | numeric(12,2) | > 0 |
| `budget_currency` | text | `KZT \| RUB \| USD \| EUR` |
| `draw_at` | timestamptz | при создании и изменении > now() |
| `exchange_at` | timestamptz | > `draw_at` |
| `invite_code` | text unique | 8 символов из алфавита без похожих букв (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`) |
| `status` | text | `open \| drawn` |
| `drawn_at` | timestamptz null | |
| `draw_failed_at` | timestamptz null | автозапуск не смог провести жеребьёвку; сбрасывается при изменении состава/исключений |
| `owner_id` | uuid | организатор |
| `created_at` | timestamptz | |

- Видят: участники группы (активные).

### 1.3 `members` — участие в группе
| Поле | Тип | Примечание |
|---|---|---|
| `id` | uuid PK | **member_id**, на него ссылаются пары, вишлисты, исключения |
| `group_id` | uuid | |
| `user_id` | uuid null | `null` после удаления аккаунта (участник «вышедший») |
| `role` | text | `organizer \| participant` |
| `status` | text | `active \| left` |
| `joined_at`, `left_at` | timestamptz | |

- unique (`group_id`, `user_id`) для не-null `user_id`.
- Видят: участники той же группы. Но для списка участников фронт использует RPC `get_group_members` (там же имя, аватар и флаг вишлиста).

### 1.4 `wishlists` и `wishlist_items` — вишлист участника в группе
`wishlists` (одна строка на участника): `member_id` PK, `do_not_gift` text ≤ 1000, `sizes` text ≤ 500, `updated_at`.

`wishlist_items`: `id`, `member_id`, `title` 1–120, `comment` ≤ 500 null, `url` ≤ 2000 null (только `http(s)://`), `image_url` null, `price_text` ≤ 40 null (два последних поля под бонус 2, можно не показывать), `position` int, `created_at`, `updated_at`.

- Видят: владелец **и его текущий даритель** (активная пара). Больше никто, включая организатора.
- Пишет: только владелец, прямым `insert/update/delete` под RLS. Редактирование разрешено и после жеребьёвки.

### 1.5 `exclusion_sets` и `exclusion_set_members` — исключения
Набор из 2 человек = пара «не дарят друг другу»; из 3+ = семья (никто из набора не дарит никому из набора). Исключения симметричны.

`exclusion_sets`: `id`, `group_id`, `created_at`. `exclusion_set_members`: (`set_id`, `member_id`) PK.

- Видит и меняет: **только организатор**, только пока `status = open`. Через RPC.

### 1.6 `assignments` — пары (результат жеребьёвки)
| Поле | Тип | Примечание |
|---|---|---|
| `id` | uuid PK | |
| `group_id` | uuid | |
| `giver_member_id` | uuid | |
| `receiver_member_id` | uuid | |
| `chat_id` | uuid | |
| `status` | text | `active \| closed` (closed = кто-то из пары удалил аккаунт) |
| `bought_at` | timestamptz null | «подарок куплен» |
| `received_at` | timestamptz null | «подарок получен» |
| `revealed_at` | timestamptz null | даритель раскрылся |
| `created_at` | timestamptz | одинаковый у всех пар одной жеребьёвки |

- Видят: **только даритель** этой пары; после `revealed_at` строку видят все участники группы.
- Получатель строку своей пары **не видит никогда** до раскрытия. Всё, что ему нужно, он получает через `get_santa_chat` (раздел 3.5).
- Организатор не видит чужие пары, только агрегаты через `get_group_progress`.
- Прямой записи нет ни у кого.
- **Таблица не входит в публикацию Realtime.**

### 1.7 `chats` — чат пары
| Поле | Тип | Примечание |
|---|---|---|
| `id` | uuid PK | случайный |
| `group_id` | uuid | |
| `receiver_member_id` | uuid | **поля дарителя нет** |
| `created_at` | timestamptz | одинаковый у всех чатов жеребьёвки |

- Видят: получатель (`receiver_member_id` = его member) и даритель (через свою строку в `assignments`).
- Связь «чат → даритель» хранится только в `assignments`, которую получатель прочитать не может.

### 1.8 `messages` — сообщения
| Поле | Тип | Примечание |
|---|---|---|
| `id` | uuid PK | |
| `chat_id` | uuid | |
| `author_role` | text | `santa \| recipient`, ставит сервер |
| `body` | text | 1–2000 символов после trim |
| `client_id` | uuid | ключ идемпотентности от клиента; unique (`chat_id`, `client_id`) |
| `created_at` | timestamptz | |

- **В строке нет ни одного user_id или member_id.** То, что Realtime отдаёт строку целиком, поэтому безопасно.
- Видят: стороны чата (как в `chats`). Прямой `select` разрешён для истории.
- Запись: только `send_message`.
- **Входит в публикацию Realtime** (единственная таблица). `replica identity` по умолчанию; для `DELETE` Realtime при включённом RLS отдаёт только первичный ключ (проверено по документации Supabase, Postgres Changes).

### 1.9 Служебные (клиенту недоступны совсем)
- `chat_reads` (`chat_id`, `side` santa|recipient, `last_read_at`): для счётчиков непрочитанного.
- `notification_outbox` (`id`, `user_id`, `kind`, `payload` jsonb, `created_at`, `sent_at`, `attempts`, `last_error`): очередь писем.
- `notification_log`: для дросселирования писем о сообщениях.

### 1.10 Storage
Bucket `avatars`, публичное чтение, запись только в `avatars/{auth.uid()}/…`, ≤ 2 МБ, `image/jpeg|png|webp`. Удаляется вместе с аккаунтом.

---

## 2. Матрица прав (кратко)

| Таблица | Аноним | Участник группы | Организатор | Даритель | Получатель |
|---|---|---|---|---|---|
| profiles | — | имена/аватары людей из общих групп | = участник | = участник | = участник |
| groups | — | читать | читать; менять через RPC | — | — |
| members | — | читать | = участник | — | — |
| wishlist_items / wishlists | — | только свой | только свой | свой + получателя | только свой |
| exclusion_* | — | — | читать/менять (до жеребьёвки) | — | — |
| assignments | — | раскрытые пары | раскрытые пары | **своя пара** | — (до раскрытия) |
| chats | — | — | — | свой чат | свой чат |
| messages | — | — | — | свой чат | свой чат |
| служебные | — | — | — | — | — |

---

## 3. Операции (RPC)

Вызов: `supabase.rpc('<name>', { ...args })`. Все функции `SECURITY DEFINER` с `search_path = ''`, `execute` выдан только роли `authenticated`. «Кто вправе» проверяется внутри функции; при нарушении бросается код из 0.1.

### 3.1 Группы и участники

**`create_group(p_name, p_budget_amount, p_budget_currency, p_draw_at, p_exchange_at)` → `groups` row**
Кто: любой вошедший. Создатель становится участником с ролью `organizer`. Ошибки: `VALIDATION_FAILED`.

**`update_group(p_group_id, p_name?, p_budget_amount?, p_budget_currency?, p_draw_at?, p_exchange_at?)` → `groups` row**
Кто: организатор. `draw_at` меняется только при `open` (иначе `GROUP_LOCKED`). Ошибки: `NOT_ORGANIZER`, `VALIDATION_FAILED`, `GROUP_LOCKED`.

**`delete_group(p_group_id)` → void**
Кто: организатор. Удаляет всё каскадно. Ошибки: `NOT_ORGANIZER`.

**`get_invite_preview(p_code)` → `{ group_id, name, member_count, status, already_member }`**
Кто: любой вошедший (аноним — нет; фронт сначала ведёт на вход, потом возвращает на `/join/<code>`). Ошибки: `INVITE_INVALID`.

**`join_group(p_code)` → `{ group_id, already_member }`**
Кто: любой вошедший. Повторный вызов участником идемпотентен. Ошибки: `INVITE_INVALID`, `JOIN_CLOSED`.

**`leave_group(p_group_id)` → void**
Кто: участник (не организатор), только до жеребьёвки. После жеребьёвки выход возможен только удалением аккаунта (3.9). Ошибки: `NOT_MEMBER`, `GROUP_LOCKED`, `OWNER_MUST_TRANSFER`.

**`remove_member(p_group_id, p_member_id)` → void**
Кто: организатор, до жеребьёвки. Снимает исключения с участием этого человека. Ошибки: `NOT_ORGANIZER`, `GROUP_LOCKED`, `CANNOT_REMOVE_SELF`, `NOT_FOUND`.

**`transfer_ownership(p_group_id, p_member_id)` → void**
Кто: организатор, в любой момент. Новый организатор должен быть активным участником. Ошибки: `NOT_ORGANIZER`, `NOT_FOUND`.

**`get_my_groups()` → `[{ group_id, name, status, my_role, member_count, draw_at, exchange_at, budget_amount, budget_currency, has_assignment }]`**
Кто: вошедший; только свои группы.

**`get_group_members(p_group_id)` → `[{ member_id, display_name, avatar_url, role, status, wishlist_filled, is_me }]`**
Кто: участник. `wishlist_filled` = есть хоть одна позиция или заполнено «что не дарить»/размеры. Содержимое вишлистов здесь не отдаётся. Вышедшие показываются с `status = left`, `display_name = null`, `avatar_url = null`. Ошибки: `NOT_MEMBER`.

### 3.2 Вишлист
Прямой доступ к таблицам под RLS:
- свой вишлист: `from('wishlists')` / `from('wishlist_items')` с `member_id = <мой member_id в группе>`;
- вишлист получателя: те же таблицы с `member_id = receiver.member_id` из `get_my_assignment`.

**`get_my_member_id(p_group_id)` → uuid** — удобство для фронта. Ошибки: `NOT_MEMBER`.

### 3.3 Исключения (только организатор, только до жеребьёвки)
**`list_exclusions(p_group_id)` → `[{ set_id, member_ids: uuid[] }]`**
**`add_exclusion(p_group_id, p_member_ids uuid[])` → `set_id`** — 2+ разных активных участника; сбрасывает `draw_failed_at`.
**`remove_exclusion(p_set_id)` → void** — сбрасывает `draw_failed_at`.
Ошибки: `NOT_ORGANIZER`, `GROUP_LOCKED`, `VALIDATION_FAILED`, `NOT_FOUND`.

### 3.4 Жеребьёвка
**`draw_check(p_group_id)` → `{ participant_count, feasible, small_group_warning }`**
Кто: организатор. Ничего не сохраняет. `small_group_warning = true` при 3 участниках (анонимность математически невозможна, см. DECISIONS). Для экрана «перед жеребьёвкой». Ошибки: `NOT_ORGANIZER`.

**`run_draw(p_group_id)` → `{ status: 'drawn', drawn_at, participant_count }`**
Кто: организатор. Пары **не возвращаются**. Создаёт `assignments` и `chats`, ставит `status = drawn`, кладёт письма «жеребьёвка проведена» всем участникам в очередь. Всё в одной транзакции с блокировкой строки группы.
Ошибки: `NOT_ORGANIZER`, `DRAW_ALREADY_DONE`, `TOO_FEW_MEMBERS`, `DRAW_IMPOSSIBLE` (ничего не сохранено).

Автозапуск: pg_cron раз в 5 минут вызывает ту же логику для групп `open` с `draw_at <= now()` и `draw_failed_at is null`. При невозможности ставит `draw_failed_at` и шлёт организатору письмо один раз.

### 3.5 Моя пара
**`get_my_assignment(p_group_id)` → `{ assignment_id, status, receiver: { member_id, display_name, avatar_url }, chat_id, bought, received, revealed } | null`**
Кто: участник. Возвращает пару, где он **даритель**. `null`, если жеребьёвки не было или пара закрыта и не заменена. Ошибки: `NOT_MEMBER`.

**`get_santa_chat(p_group_id)` → `{ chat_id, received, santa_left } | null`**
Кто: участник. Для роли **получателя**. Возвращает **только** id чата, свой флаг «получено» и признак, что дарителя больше нет. Ни дарителя, ни `bought` не возвращает (SPEC 3.7: получатель не видит, куплен ли подарок). Ошибки: `NOT_MEMBER`.

### 3.6 Статусы и прогресс
**`set_bought(p_group_id, p_value boolean)` → void** — даритель своей активной пары. Обратимо. Ошибки: `NO_ASSIGNMENT`.
**`set_received(p_group_id, p_value boolean)` → void** — получатель своей активной пары. Обратимо. Ошибки: `NO_ASSIGNMENT`.
**`get_group_progress(p_group_id)` → `{ total, bought, received }`** — организатор; только числа по активным парам. Ошибки: `NOT_ORGANIZER`.

### 3.7 Чат
**История:** `from('messages').select('id, chat_id, author_role, body, client_id, created_at').eq('chat_id', id).order('created_at')`. Пагинация через `lt('created_at', …)` и `limit(50)`.

**`send_message(p_chat_id, p_body, p_client_id)` → `messages` row**
Кто: сторона чата. `author_role` вычисляет сервер. Повтор с тем же `client_id` возвращает уже сохранённое сообщение, дубля нет (кнопка «повторить отправку»). Ставит в очередь письмо второй стороне не чаще 1 раза в 15 минут на чат и сторону.
Ошибки: `NOT_FOUND`, `VALIDATION_FAILED` (`details: 'body'` пусто или > 2000), `RATE_LIMITED`.

**`mark_chat_read(p_chat_id)` → void**
**`get_unread_counts(p_group_id)` → `{ as_santa: int, as_recipient: int }`**

**Realtime:**
```ts
supabase.channel(`chat:${chatId}`)
  .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
      (p) => /* p.new: { id, chat_id, author_role, body, client_id, created_at } */)
  .subscribe()
```
Фронт сверяет `client_id`, чтобы не задвоить своё оптимистичное сообщение. Отображение собеседника: если `author_role` не моя роль, то у получателя подпись «Тайный Санта», у дарителя имя получателя.

### 3.8 Раскрытие (SPEC 3.10)
**`reveal_my_pair(p_group_id)` → void** — даритель активной пары, только при `now() >= exchange_at`. Необратимо. Ошибки: `NO_ASSIGNMENT`, `REVEAL_NOT_YET`, `ALREADY_REVEALED`.
**`get_reveals(p_group_id)` → `[{ giver: {member_id, display_name, avatar_url}, receiver: {…}, revealed_at }]`** — участник; только раскрытые пары. Для экрана раскрытия фронт перезапрашивает раз в 5 секунд (assignments в Realtime не публикуем намеренно).

### 3.9 Аккаунт
**Edge Function `delete-account`** (POST, с JWT пользователя): `supabase.functions.invoke('delete-account')`.
Ответ: `{ ok: true }` или ошибка `OWNER_MUST_TRANSFER` с `group_ids`.
Логика (SPEC 3.9):
- организатор хотя бы одной группы → отказ `OWNER_MUST_TRANSFER`; фронт показывает выбор «передать группу» (`transfer_ownership`) или «удалить группу» (`delete_group`);
- группы до жеребьёвки: участник удаляется, его исключения снимаются;
- группы после жеребьёвки: `members.status = left`, `user_id = null`; пара, где он получатель, закрывается, его даритель получает письмо «Ваш получатель покинул группу»; вишлист и чаты с его участием удаляются; **пара, где он даритель: см. открытый вопрос Q1**;
- удаляются аватар в Storage, профиль, `auth.users`.

### 3.10 Бонус 2 (позже, не в MVP)
**Edge Function `unfurl-url`** `{ url }` → `{ title?, image_url?, price_text? }`. Защита от SSRF (запрет приватных адресов и редиректов на них), таймаут 5 с, лимит размера ответа. Контракт уточним, когда дойдём.

---

## 4. Уведомления (email)

Отправка: очередь `notification_outbox` → pg_cron раз в минуту → Edge Function `send-notifications` → провайдер (Resend). Язык письма по `profiles.locale`.

| `kind` | Кому | Содержание |
|---|---|---|
| `draw_done` | всем участникам | «Жеребьёвка в группе {group} проведена» + ссылка. Без имени получателя |
| `draw_failed` | организатору | «Автоматическая жеребьёвка невозможна: уберите исключения» |
| `new_message_to_recipient` | получателю | «Тайный Санта написал вам» (группа, ссылка), без текста сообщения |
| `new_message_to_santa` | дарителю | «Новое сообщение в группе {group}», без имени и текста |
| `exchange_soon_3d`, `exchange_soon_1d` | всем активным | «До вручения 3 дня / 1 день» |
| `recipient_left` | дарителю вышедшего | «Ваш получатель покинул группу» |

Ни одно письмо не содержит пар и имени собеседника по чату.

---

## 5. Вход

- Email OTP (6 цифр) через `supabase.auth.signInWithOtp({ email })` → `supabase.auth.verifyOtp({ email, token, type: 'email' })`. В шаблоне письма `{{ .Token }}`. Magic link не используем как основной: он ломается при открытии на другом устройстве и от предзагрузки ссылок почтовыми сканерами.
- После первого входа фронт просит имя (`profiles.display_name` пустой → экран онбординга).
- Вход по ссылке приглашения: `/join/<code>` без сессии → вход → возврат на `/join/<code>`.

---

## 6. Задачи по расписанию (pg_cron)

| Задача | Частота |
|---|---|
| автозапуск жеребьёвки | 5 мин |
| отправка очереди писем | 1 мин |
| напоминания за 3 и 1 день до `exchange_at` | 1 час (с дедупликацией) |
| защита от засыпания | внешний пинг раз в сутки (Vercel Cron → лёгкий эндпоинт, читающий БД); см. REQUESTS |

---

## 7. Тесты анонимности и прав (полоса A, Vitest против локального/тестового Supabase)

Каждый тест работает от имени реального пользователя (JWT) и смотрит на **сырые** ответы PostgREST/Realtime.

1. Аноним: `select` из каждой таблицы и вызов каждой RPC → пусто или отказ.
2. Участник не читает `assignments` чужих пар (ни `select *`, ни фильтр по `receiver_member_id`).
3. Организатор не читает `assignments` чужих пар; `get_group_progress` отдаёт только числа.
4. Получатель: `get_santa_chat`, `chats`, `messages`, Realtime-события чата не содержат ни `giver_member_id`, ни user_id/member_id дарителя (проверка по всем полям payload против множества id дарителя).
5. Вишлист видят только владелец и его даритель.
6. Исключения видит только организатор.
7. Жеребьёвка: набор §3.4 SPEC (3/4/5/10 участников многократно, пары, семья из 3, невозможный случай, 3 + 1 исключение, повторный вызов, автозапуск) + проверка равномерности хи-квадрат на 4 участниках.
8. Раскрытие: до `exchange_at` отказ; чужую пару раскрыть нельзя; после раскрытия видна всем, нераскрытые скрыты.
9. Удаление аккаунта: до и после жеребьёвки по SPEC 3.9; группа продолжает работать.
10. Секреты: в собранном клиентском бандле нет `service_role` и других серверных ключей (поиск по `.next/static`).

---

## 8. Тестовые данные

`supabase/seed.sql` (только локально): 6 пользователей O, A, B, C, D, E (`o@santa.test` … `e@santa.test`), группа «Офис 2026», бюджет 10 000 KZT, вишлисты у 4 из 6, исключение A↔B. Для прод-демо данные создаются вручную по README.

---

## 9. Открытые вопросы (нужно решение человека)

- **Q1.** Пара, где вышедший — **даритель**: его получатель X остаётся без подарка. Предложение A: если даритель вышедшего G ≠ X и G↔X не в исключениях, G начинает дарить X (новый чат), G получает письмо «у вас новый получатель»; иначе X видит «Ваш Тайный Санта покинул группу» (`santa_left = true`). Побочный эффект: G узнаёт, кому дарил вышедший (вышедший уже удалён, считаем приемлемым).
- **Q2.** Группа из 3 человек: разрешаем по SPEC, но показываем организатору предупреждение и пишем в README «Известные ограничения».
- **Q3.** Видят ли рядовые участники прогресс группы (`get_group_progress`)? По SPEC только организатор, так и делаем.

---

## 10. Потребности экранов (заполняет полоса B)

> B: какому экрану какие вызовы нужны, чего не хватает, где видишь проблемы.

---

## Журнал изменений
- v0.1: черновик полосы A.
