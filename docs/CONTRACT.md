# CONTRACT: договор между бэкендом (полоса A) и экранами (полосы B1, B2, C)

Статус: **v1.0, принят 2026-12-05.** Правит только полоса A. Если экрану чего-то не хватает или что-то не сходится, пишите в `docs/REQUESTS.md`; A вносит правку сюда с записью в журнал изменений в конце и сообщает в общий чат.

Supabase-проект: `secret-santa`, ref `qbqnyujgkdqlrweylwmr`, регион eu-central-1. URL и publishable-ключ передаются лично, в git не попадают (`.env.local`).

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

Фронт показывает перевод `errors.<message>`; неизвестный код → `errors.UNKNOWN`. `details` машиночитаем (имя поля, число), в UI напрямую не выводится. Если деталей нет, `details` и `hint` равны пустой строке `""`, а не `null`.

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
| `DEMO_ACCOUNT` | действие запрещено для общего демо-аккаунта (удаление аккаунта); фронт пишет «Демо-аккаунт удалить нельзя, войдите своей почтой» |
| `UNFURL_FAILED` | `/api/unfurl` не смог подтянуть товар (магазин закрыт для роботов, не страница товара, таймаут); фронт оставляет ручную форму |
| `RATE_LIMITED` | слишком частые сообщения (> 20 за минуту в одном чате) |
| `POOL_LOCKED` | складчина уже куплена или отменена: взносы и статус не меняются; `details` = текущий статус |
| `NOT_POOL_CREATOR` | статус складчины меняет только её создатель (если создатель вышел из группы — организатор) |
| `GROUP_FULL` | в группе уже 500 активных участников (вступление, v1.14); `details` = `500` |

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

`wishlist_items`: `id`, `member_id`, `title` 1–120, `comment` ≤ 500 null, `url` ≤ 2000 null (только `http(s)://`), `image_url` null, `price_text` ≤ 40 null, `price` numeric > 0 null и `currency` ISO-код null (только парой), `brand` ≤ 80 null, `specs` jsonb null (массив `{name, value}`, до 6), `position` int, `created_at`, `updated_at`. Поля карточки заполняет бонус 2 (§3.10), участник может их править и сохраняет сам. `image_url` принимается только как файл из папки владельца в публичном бакете `wishlist` нашего проекта (триггер `wishlist_items_own_image`): картинку кладёт `/api/unfurl`, чужие адреса не показываются, чтобы браузер дарителя не ходил на сервер получателя.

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
Bucket `avatars` (на проде), публичное чтение, запись только в `avatars/{auth.uid()}/…`, ≤ 2 МБ, `image/jpeg|png|webp`. Загрузка: `storage.from('avatars').upload(`${uid}/avatar.webp`, file, { upsert: true })`, затем `getPublicUrl` и запись URL в `profiles.avatar_url`. Удалять файлы из SQL Supabase запрещает, поэтому перед `delete_my_account` клиент сам удаляет свою папку: `storage.from('avatars').list(uid)` → `remove([...])`.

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
| pools / pool_contributions | — | читать сборы группы, **кроме сборов для себя** | = участник | = участник | **не видит сбор для себя** |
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
**`draw_check(p_group_id)` → `[{ participant_count, feasible, small_group_warning, blocked_member_ids }]`**
Кто: организатор. Ничего не сохраняет. `small_group_warning = true` при 3 участниках (анонимность математически невозможна, см. DECISIONS). `blocked_member_ids`: участники, которым при текущих исключениях не хватает получателя (пусто, если жеребьёвка возможна); экран называет их по именам из `get_group_members`. Ошибки: `NOT_ORGANIZER`.

**`run_draw(p_group_id)` → `{ status: 'drawn', drawn_at, participant_count }`**
Кто: организатор. Пары **не возвращаются**. Создаёт `assignments` и `chats`, ставит `status = drawn`, кладёт письма «жеребьёвка проведена» всем участникам в очередь. Всё в одной транзакции с блокировкой строки группы.
Ошибки: `NOT_ORGANIZER`, `DRAW_ALREADY_DONE`, `TOO_FEW_MEMBERS` (`details` = число участников), `DRAW_IMPOSSIBLE` (ничего не сохранено; `details` = JSON-массив `member_id`, кому не хватает получателя; `hint` = `remove_exclusions`). Возвращает массив из одной строки, как все табличные RPC.
Алгоритм: случайная перестановка на криптостойком генераторе с отбраковкой, поэтому все допустимые варианты равновероятны; при очень плотных исключениях запасной путь через паросочетание. Невозможность и список «кому не хватает» по теореме Холла.

Автозапуск: pg_cron раз в 5 минут вызывает ту же логику для групп `open` с `draw_at <= now()` и `draw_failed_at is null`. При невозможности ставит `draw_failed_at` и шлёт организатору письмо один раз.

### 3.5 Моя пара
**`get_my_assignment(p_group_id)` → `[{ assignment_id, status, receiver_member_id, receiver_display_name, receiver_avatar_url, chat_id, bought, received, revealed }]`** (пустой массив = пары нет; поля получателя плоские, а не вложенный объект)
Кто: участник. Возвращает пару, где он **даритель**. `null`, если жеребьёвки не было или пара закрыта и не заменена. Ошибки: `NOT_MEMBER`.

**`get_santa_chat(p_group_id)` → `[{ chat_id, received, santa_left }]`** (пустой массив = чата нет)
Кто: участник. Для роли **получателя**. Возвращает **только** id чата, свой флаг «получено» и признак, что дарителя больше нет. Ни дарителя, ни `bought` не возвращает (SPEC 3.7: получатель не видит, куплен ли подарок). Ошибки: `NOT_MEMBER`.

### 3.6 Статусы и прогресс
**`set_bought(p_group_id, p_value boolean)` → void** — даритель своей активной пары. Обратимо. Ошибки: `NO_ASSIGNMENT`.
**`set_received(p_group_id, p_value boolean)` → void** — получатель своей активной пары. Обратимо. Ошибки: `NO_ASSIGNMENT`.
**`get_group_progress(p_group_id)` → `{ total, bought, received }`** — организатор; только числа по активным парам. Ошибки: `NOT_ORGANIZER`.

### 3.7 Чат
**История:** `from('messages').select('id, chat_id, author_role, body, client_id, created_at').eq('chat_id', id).order('created_at')`. Пагинация через `lt('created_at', …)` и `limit(50)`.

**`send_message(p_chat_id, p_body, p_client_id)` → `messages` row**
Кто: сторона чата. `author_role` вычисляет сервер. Повтор с тем же `client_id` возвращает уже сохранённое сообщение, дубля нет (кнопка «повторить отправку»). Ставит в очередь письмо второй стороне не чаще 1 раза в 15 минут на чат и сторону (подключится с очередью писем в M3). `body` обрезается по краям. Лимит 20 сообщений в минуту считается отдельно для каждой стороны чата.
Ошибки: `NOT_FOUND`, `VALIDATION_FAILED` (`details: 'body'` пусто или > 2000), `RATE_LIMITED`.

**`mark_chat_read(p_chat_id)` → void** — посторонним `NOT_FOUND`.
**`get_unread_counts(p_group_id)` → `[{ as_santa: int, as_recipient: int }]`** — непрочитанное считается по стороне чата; своё отправленное сообщение сам отмечает чат прочитанным для своей стороны (ответил, значит прочитал).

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
**`get_reveals(p_group_id)` → `[{ giver_member_id, giver_display_name, giver_avatar_url, receiver_member_id, receiver_display_name, receiver_avatar_url, revealed_at }]`** (плоские поля; у вышедших имя и аватар `null`) — участник; только раскрытые пары. Для экрана раскрытия фронт перезапрашивает раз в 5 секунд (assignments в Realtime не публикуем намеренно).

### 3.9 Аккаунт
**RPC `delete_my_account()` → void**: `supabase.rpc('delete_my_account')`, затем `supabase.auth.signOut()`. Edge Function не нужна: функцию исполняет владелец БД, `service_role` не используется.
Ошибка `OWNER_MUST_TRANSFER`, `details` = JSON-массив `group_id`.
Логика (SPEC 3.9):
- организатор хотя бы одной группы → отказ `OWNER_MUST_TRANSFER`; фронт показывает выбор «передать группу» (`transfer_ownership`) или «удалить группу» (`delete_group`);
- группы до жеребьёвки: участник удаляется, его исключения снимаются;
- группы после жеребьёвки: `members.status = left`, `user_id = null`; пара, где он получатель, удаляется вместе с чатом (письмо дарителю «Ваш получатель покинул группу» придёт с очередью писем); вишлист удаляется; пара, где он даритель, по Q1: его даритель начинает дарить его получателю в новом чате, а если нельзя (тот же человек или исключение), пара закрывается, сообщения ушедшего удаляются, получатель видит `santa_left = true`;
- удаляются профиль и `auth.users`; файлы аватара клиент удаляет сам до вызова (см. 1.10).

### 3.10 Бонус 2 «Товар по ссылке» (v1.10)
**`POST /api/unfurl`** (маршрут Next.js, только для вошедших, тот же Origin) `{ url }` →
`200 { item: { title, image_url|null, price|null, currency|null, brand|null, specs: [{name, value}] (до 6), source: 'jsonld'|'microdata'|'og'|'site' } }`
или `422 { error: 'UNFURL_FAILED', reason }`, `401 NOT_AUTHENTICATED`, `400 VALIDATION_FAILED`, `429 RATE_LIMITED` (20 запросов за 10 минут).
В базу маршрут не пишет: карточку сохраняет участник обычным `insert` в `wishlist_items`.
- Порядок извлечения: JSON-LD `Product` → microdata → OpenGraph. Голый `<title>` не берётся (заглушки антибота). Цена 0 не цена.
- Wildberries: страница закрыта антиботом, берём открытый JSON карточки с CDN `basket-NN.wbbasket.ru` (имя, бренд, фото, характеристики; цены там нет). Ozon закрыт антиботом: честный `UNFURL_FAILED`. Kaspi отдаёт полную разметку обычным IP, но серверам дата-центров (Vercel iad1, AWS Frankfurt: проверено 06.12) отвечает `429` со страницей антибота; поэтому для Kaspi (и только для него) после неудачного прямого запроса страница берётся через публичный ридер r.jina.ai (`X-Return-Format: html`, таймаут 12 с); наружу уходит только ссылка на товар.
- Защита: только http(s) на портах 80/443, без логина в URL; адрес проверяется при соединении (после DNS и на каждом редиректе, ≤ 3) и для IP прямо в ссылке; закрыты приватные, локальные, служебные IPv4/IPv6 и IPv6 с вложенным IPv4. 5 секунд на всё, ≤ 2 МБ после распаковки, только `text/html` (или JSON для WB). Картинку не проксируем.
- Код: `src/lib/unfurl/*`, тесты рядом.


### 3.11 Бонус «Групповая складчина» (v1.13)
Участники группы скидываются на один крупный подарок. Реальных платежей и реквизитов нет: обещанная сумма, отметка «перевёл» и статус сбора. С парами Тайного Санты не связана. Доступна и до, и после жеребьёвки.
Таблицы (запись только через RPC, `select` по RLS):
- `pools`: `id`, `group_id`, `creator_member_id` (null, если создатель вышел до жеребьёвки), `title` 1–120, `note` ≤ 500 | null, `target_amount` numeric(12,2) в (0; 9 999 999 999], `currency` (копия валюты группы на момент создания), `recipient_member_id` | `recipient_name` 1–80 (ровно одно из двух), `status` `collecting | collected | bought | cancelled`, `created_at`, `updated_at`.
- `pool_contributions`: PK (`pool_id`, `member_id`), `amount` numeric(12,2) в (0; цель], `transferred_at` | null, `created_at`, `updated_at`.
- **Видят:** активные участники группы, **кроме получателя-участника**: сбор для себя он не видит ни строкой, ни в RPC, а RPC с его `pool_id` отвечают `NOT_FOUND`, как для несуществующего. Получатель ушёл до жеребьёвки — сбор удаляется вместе со взносами.

RPC:
- **`create_pool(p_group_id, p_title, p_target_amount, p_recipient_member_id?, p_recipient_name?, p_note?)` → uuid** — любой участник. Получатель: активный участник этой группы, не сам создатель, либо имя человека не из группы. Не больше 10 открытых сборов на создателя. Ошибки: `NOT_MEMBER`, `VALIDATION_FAILED` (`title`, `target_amount`, `note`, `recipient`, `recipient_member_id`, `recipient_name`, `pool_limit`).
- **`pledge_to_pool(p_pool_id, p_amount)` → void** — обещать или изменить свой взнос; новая сумма снимает отметку «перевёл». Ошибки: `NOT_FOUND`, `POOL_LOCKED`, `VALIDATION_FAILED` (`amount`: > 0, ≤ цели, ≤ 2 знаков).
- **`set_contribution_transferred(p_pool_id, p_transferred)` → void** — отметить свой взнос переведённым или снять отметку. Ошибки: `NOT_FOUND` (нет своего взноса), `POOL_LOCKED`.
- **`withdraw_contribution(p_pool_id)` → void** — отозвать свой взнос (повтор безопасен). Ошибки: `NOT_FOUND`, `POOL_LOCKED`.
- **`set_pool_status(p_pool_id, p_status)` → void** — создатель (вышел — организатор): `collecting ⇄ collected → bought`, `collecting | collected → cancelled`; `bought` и `cancelled` окончательны. Ошибки: `NOT_FOUND`, `VALIDATION_FAILED` (`status`), `NOT_POOL_CREATOR`, `POOL_LOCKED`.
- **`get_group_pools(p_group_id)` → `[{ pool_id, title, note, target_amount, currency, status, recipient_member_id, recipient_name, creator_member_id, creator_name, can_manage, pledged_total, transferred_total, contributor_count, my_amount, my_transferred_at, created_at }]`** — открытые сборы первыми, новые выше; `recipient_name` у участника — его текущее имя (у ушедшего `null`). Ошибка `NOT_MEMBER`.
- **`get_pool_contributions(p_group_id)` → `[{ pool_id, member_id, display_name, avatar_url, amount, transferred_at, is_me }]`** — взносы всех видимых сборов группы; у ушедших имя и аватар `null`. Ошибка `NOT_MEMBER`.
- Уведомлений складчина не шлёт. Тест: `supabase/tests/pool.mjs`.
### 3.12 Бонус «Корпоративный режим» (v1.14)
Миграция `20261206072126_corporate.sql`.
- **Размер группы:** до 500 активных участников. 501-й получает `GROUP_FULL` (триггер на `members`, `join_group` не менялся). Других пределов на размер нет ни в схеме, ни в UI.
- **Жеребьёвка на 500:** `private.draw_inputs` переписана без n² подзапросов, результат тот же (тест сверяет с прежней формулой). Замеры на встроенном Postgres, `run_draw` с исключениями: 50 — 6 мс, 200 — 17 мс, 500 — 47 мс (было 9 мс / 193 мс / 3,2 с). 500 человек в 10 отделах по 50 (отбраковка не сходится, работает паросочетание) — около 1,7 с.
- **Таблица `group_invites`** (`id, group_id, email (lower), name ≤ 50, joined_member_id, joined_at, email_sent_at, created_by, created_at`, уникально `(group_id, email)`). Видит только организатор группы (RLS), прямой записи нет. Почта приглашённых — данные, которые ввёл сам организатор; почты участников из `auth.users` по-прежнему никому не отдаются: импорт сообщает только число «уже в группе».
- **RPC `import_group_invites(p_group_id, p_text)`** → `{ added, already_member, already_invited, duplicates, errors: [{ line, reason: 'email'|'name'|'format' }] }`. Только организатор (`NOT_ORGANIZER`), только до жеребьёвки (`GROUP_LOCKED`). Строка на человека, разделитель `;`, `,` или таб, порядок полей любой (поле с `@` — почта), первая строка без `@` — заголовок, кавычки снимаются. До 500 непустых строк (`VALIDATION_FAILED`, `details` = `rows`), до 100 000 символов (`text`), до 1000 приглашений в группе (`invites_total`).
- **RPC `get_group_invites(p_group_id)`** → `invite_id, email, name, status ('pending'|'joined'), joined_at, created_at`; только организатор, после жеребьёвки тоже.
- **RPC `remove_group_invite(p_invite_id)`**; чужое или несуществующее → `NOT_FOUND`.
- **Отметка «вступил»:** триггер на вставку в `members` сравнивает почту аккаунта (без учёта регистра) с приглашениями этой группы.
- **Письма:** не отправляются. Для будущей рассылки есть `email_sent_at` и индекс `group_invites_unsent_idx` (неотправленные и не вступившие); отправщик ставит `email_sent_at` и берёт ссылку `/join/<invite_code>`. Пока организатор копирует персональный текст на экране `/groups/[id]/invites`.

---

## 4. Уведомления (email)

Отправка: очередь `notification_outbox` → pg_cron раз в минуту → Edge Function `send-notifications` → SMTP-провайдер. Язык письма по `profiles.locale`.

**Провайдер без своего домена.** Resend, Mailgun и Amazon SES без домена шлют только на заранее подтверждённые адреса, встроенная почта Supabase пропускает около 2 писем в час. Поэтому: коды входа через Gmail SMTP (пароль приложения, около 500 писем в день, письмо уходит из самого Gmail), письма уведомлений через Mailjet API (один подтверждённый отправитель, домен не нужен). Жюри входит через демо-вход (раздел 5.1), поэтому вход жюри от почты не зависит. Ограничение честно описываем в README.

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


### 4.1 Как устроено (v1.6)
- **Одна таблица `notifications`** — лента в приложении и очередь писем. Клиент читает свою ленту напрямую: `from('notifications').select('id, kind, title, body, link, created_at, read_at').order('created_at', { ascending: false }).limit(30)` (RLS: только свои). Непрочитанное: `read_at is null`. Прочитать: `rpc('mark_notifications_read', { p_ids })`, без `p_ids` — все. `title`/`body` уже на языке пользователя (`profiles.locale`), `link` — путь `/groups/<id>`.
- **События (триггеры в БД):** `draw_done` всем участникам; `draw_failed` организатору один раз; `message_to_recipient` / `message_to_santa` второй стороне без текста, не чаще раза в 15 минут, пока прошлое не прочитано; `recipient_left` или `new_recipient` дарителю вышедшего (Q1); `exchange_soon_3d` / `exchange_soon_1d` раз в день не раньше 08:00 по Алматы.
- **Письма:** pg_cron раз в минуту отправляет неотправленное за последние сутки через Mailjet API (`pg_net`). Ключи в Supabase Vault: `mailjet_api_key`, `mailjet_secret_key`, адрес отправителя `mail_sender_email` (подтверждённый в Mailjet), опционально `site_url`. Без ключей писем нет, лента работает. На `@demo.santa.test` письма не шлются.
- **Коды входа (OTP)** идут не через эту очередь, а через SMTP в настройках Supabase Auth (Gmail с паролем приложения: письмо уходит из самого Gmail и не падает в спам).
- Анонимность: в уведомлениях получателя нет id дарителя (тест в `supabase/tests/notifications.mjs`).

### 4.2 Telegram-бот (бонус, v1.13)
- **Включение.** Бот работает, только когда заданы Vault `telegram_bot_token` и `telegram_webhook_secret` (≥ 16 символов) и переменные Vercel `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` (тот же секрет). Нет чего-то — выключено: карточки в профиле нет, вебхук `503 { error: 'TELEGRAM_DISABLED' }`, `private.send_pending_telegram()` возвращает 0. Шаги для человека — README, раздел «Telegram-бот».
- **Таблица `telegram_links`** (`user_id` PK, `chat_id` unique, `linked_at`). Клиент читает только свою строку и только `user_id`, `linked_at`: `from('telegram_links').select('linked_at').maybeSingle()`; `chat_id` не отдаётся даже владельцу. Писать напрямую нельзя. Удаляется вместе с аккаунтом. Токены привязки лежат в `private.telegram_link_tokens` (только sha256), через API не видны.
- **`telegram_link_token()` → text** (authenticated). Новый одноразовый токен: 64 hex-символа, живёт 15 минут, прежние токены пользователя гаснут. Фронт строит ссылку `https://t.me/<TELEGRAM_BOT_USERNAME>?start=<токен>` и раз в 3 с проверяет `telegram_links`, пока ссылка жива.
- **`telegram_unlink()` → boolean** (authenticated). Отключить из профиля; `true`, если привязка была.
- **`telegram_link(p_secret, p_token, p_chat_id)` → text locale** (только anon, вызывает вебхук). Привязывает чат к владельцу токена, токен сгорает. Один чат — один аккаунт (чат, привязанный к другому аккаунту, переезжает). Ошибки: `NOT_AUTHENTICATED` (`details` = `telegram_secret`: секрет не совпал с Vault или его нет), `VALIDATION_FAILED` (`token`, `chat_id`), `NOT_FOUND` (токена нет, истёк или уже использован).
- **`telegram_unlink_chat(p_secret, p_chat_id)` → text locale | null** (только anon, команда `/stop`). `null`, если чат не был привязан. Ошибки: `NOT_AUTHENTICATED`, `VALIDATION_FAILED`.
- **Почему anon безопасен.** `service_role` в Next.js не используется, поэтому вебхук ходит в базу анонимным ключом. Без секрета вебхука (он есть только в Vercel, Vault и у Telegram) обе RPC отвечают `NOT_AUTHENTICATED`. Привязка дополнительно требует живой токен, а его выдают только самому вошедшему пользователю: 244 бита случайности, 15 минут, один раз, в базе только хеш. Худший случай утечки секрета — отвязать чужой чат по `chat_id` (`/stop`); привязать чужой аккаунт без его токена нельзя. Вебхук сверяет заголовок `X-Telegram-Bot-Api-Secret-Token` за постоянное время до любого обращения к базе.
- **Вебхук `POST /api/telegram/webhook`.** Только личные чаты. `/start <токен>` — привязка, `/start` и любой другой текст — приветствие, `/stop` — отвязка. Ответ бота идёт в теле ответа вебхука (`method: sendMessage`), поэтому токен бота серверу Next.js не нужен. Язык ответа: после привязки и `/stop` — язык профиля, иначе язык клиента Telegram (kk/ru/en, по умолчанию ru). Тексты в `messages/*.json` → `telegram.*`. Под ответом кнопка Web App «Открыть приложение» (если `NEXT_PUBLIC_SITE_URL` на https). Коды: `200`, `401 { error: 'FORBIDDEN' }`, `503 { error: 'TELEGRAM_DISABLED' }`.
- **Отправка.** pg_cron `send-telegram` раз в минуту: до 50 уведомлений за сутки с `telegram_sent_at is null` тем, у кого есть привязка, и только созданных после привязки. Текст — `title` (жирным) и `body` из `notifications` (те же анонимные тексты, что в ленте и письмах), кнопка «Открыть» ведёт на `site_url || link`. Отдельная метка `notifications.telegram_sent_at`, `email_sent_at` не трогается. В запросе нет id пользователей.

## 5. Вход

- Email OTP (6 цифр) через `supabase.auth.signInWithOtp({ email })` → `supabase.auth.verifyOtp({ email, token, type: 'email' })`. В шаблоне письма `{{ .Token }}`. Magic link не используем как основной: он ломается при открытии на другом устройстве и от предзагрузки ссылок почтовыми сканерами.
- После первого входа фронт просит имя (`profiles.display_name` пустой → экран онбординга).
- Вход по ссылке приглашения: `/join/<code>` без сессии → вход → возврат на `/join/<code>`.

### 5.1 Демо-вход «Войти как…»

- Шесть демо-аккаунтов: Томирис, Асхат, Малика, Ильяс, Айсулу, Рустем (`tomiris@demo.santa.test` … `rustem@demo.santa.test`), у каждого аватар-герой.
- Три демо-группы, где все шестеро участники и Томирис организатор: «Офис · до жеребьёвки» (`open`, вишлисты у 4 из 6, исключение Асхат ↔ Малика), «Друзья · пары готовы» (`drawn`, у всех есть пары и по паре сообщений в чатах), «Семья · день вручения» (`drawn`, `exchange_at` в прошлом, 3 пары из 6 раскрыты).
- Вход: экран входа показывает героев; нажатие вызывает Route Handler `POST /api/demo/login` с телом `{ hero: 'aliya' | 'bekzat' | 'dana' | 'erlan' | 'zhanar' | 'timur' }`. Сервер проверяет `hero` по белому списку и делает `signInWithPassword` под паролем из серверной переменной `DEMO_USERS_PASSWORD` (не `NEXT_PUBLIC_`), сессия ставится в cookie через `@supabase/ssr`. `service_role` не используется. Ответ `{ ok: true }` или `400 { error: 'VALIDATION_FAILED' }`.
- Демо-аккаунты живут по тем же правилам RLS, что и обычные: никаких обходов прав. Их нельзя удалить (`DEMO_ACCOUNT`), смена пароля и почты через Auth API молча игнорируется, демо-группы пересоздаются каждую ночь в 02:00 по Алматы (pg_cron `demo-reset`).
- Демо-данные создают функции `private.seed_demo_users(пароль)` и `private.seed_demo_data()` (только postgres, идемпотентно). Перед показом A запускает `select private.seed_demo_data();`: все группы, где есть демо-герой, пересоздаются, имена героев возвращаются. Даты в группах считаются от `now()`.
- Файлы: `src/app/api/demo/login/route.ts` делает полоса A (готов, сам создаёт серверный клиент Supabase), `src/lib/supabase/**` делает C, кнопки героев на экране входа делает B1. Ответы: `200 { ok: true }`, `400 { error: 'VALIDATION_FAILED', details: 'hero' }`, `403 { error: 'FORBIDDEN' }` (чужой Origin), `429 { error: 'RATE_LIMITED' }`, `502 { error: 'DEMO_LOGIN_FAILED' }`, `503 { error: 'DEMO_DISABLED' }` (нет серверных переменных).

---

## 6. Задачи по расписанию (pg_cron)

| Задача | Частота |
|---|---|
| автозапуск жеребьёвки | 5 мин |
| отправка очереди писем | 1 мин |
| отправка уведомлений в Telegram (`send-telegram`) | 1 мин |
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
11. Дифференциальный: одни и те же люди, две разные жеребьёвки, одинаковый сценарий; всё, что видит участник, кроме своей пары, совпадает (`supabase/tests/differential.mjs`, проверен подложенной утечкой).

---

## 8. Тестовые данные

`supabase/seed.sql` (только локально, для тестов прав): 6 пользователей O, A, B, C, D, E (`o@santa.test` … `e@santa.test`), группа «Офис 2026», бюджет 10 000 KZT, вишлисты у 4 из 6, исключение A↔B. Для прода и показа жюри: `supabase/seed-demo.sql` из раздела 5.1.

---

## 9. Решённые вопросы (решение человека 2026-12-05)

- **Q1. Вышел даритель.** Если даритель вышедшего G ≠ X и G↔X не в исключениях, G начинает дарить X (новый чат), G получает письмо «у вас новый получатель»; иначе X видит «Ваш Тайный Санта покинул группу» (`santa_left = true`). G узнаёт, кому дарил вышедший: считаем приемлемым, вышедший уже удалён.
- **Q2. Группа из трёх.** Разрешаем по SPEC, организатор видит предупреждение (`small_group_warning`), в README раздел «Известные ограничения».
- **Q3. Прогресс группы.** В MVP `get_group_progress` только для организатора, как в SPEC. Бонус «Живая гирлянда» после гейта добавит отдельную функцию для участников, отдающую только числа.
- Вход по коду из письма (OTP), не magic link; письма о сообщениях не чаще 1 раза в 15 минут на чат и сторону; демо-вход по разделу 5.1.

---

## 10. Потребности экранов

Полосы и экраны: `docs/PLAN-MVP.md`. Чего не хватает экрану, пишите в `docs/REQUESTS.md` с указанием экрана и вызова.

| Экран | Полоса | Вызовы |
|---|---|---|
| Вход, онбординг | B1 | `auth.signInWithOtp`, `auth.verifyOtp`, `POST /api/demo/login`, `profiles` update |
| Мои группы | B1 | `get_my_groups` |
| Создать или изменить группу | B1 | `create_group`, `update_group`, `delete_group` |
| Вступление | B1 | `get_invite_preview`, `join_group` |
| Участники | B1 | `get_group_members`, `remove_member`, `transfer_ownership`, `leave_group` |
| Вишлист | B1 | `wishlists`, `wishlist_items`, `get_my_member_id` |
| Исключения | B1 | `list_exclusions`, `add_exclusion`, `remove_exclusion` |
| Жеребьёвка | B2 | `draw_check`, `run_draw` |
| Кому я дарю | B2 | `get_my_assignment`, вишлист получателя, `set_bought` |
| Мой Санта | B2 | `get_santa_chat`, `set_received` |
| Чат | B2 | `messages`, `send_message`, `mark_chat_read`, `get_unread_counts`, Realtime |
| Прогресс | B2 | `get_group_progress` |
| Раскрытие | B2 | `reveal_my_pair`, `get_reveals` |
| Профиль, удаление | B1 | `profiles`, `delete_my_account` |
| Приглашения по списку | — | `import_group_invites`, `get_group_invites`, `remove_group_invite` |

---

## Журнал изменений
- v0.1: черновик полосы A.
- v1.0 (2026-12-05): принят. Решены Q1–Q3; добавлен демо-вход (5.1) и демо-данные; почта через Brevo SMTP без домена; раздел 10 заполнен по `docs/PLAN-MVP.md`; создан проект Supabase.
- v1.1 (2026-12-05): M1 на проде: миграции `core_groups` и `demo_seed`, RPC 3.1–3.3, типы в `supabase/database.types.ts`. Пустые `details`/`hint` = `""`. Демо-аккаунты созданы (id `de000000-0000-4000-8000-00000000000N`), группа «Офис · до жеребьёвки» готова, остальные две в M2/M3. Внутренние функции живут в схеме `private` и через API не видны.
- v1.2 (2026-12-05): демо-вход готов (`POST /api/demo/login`, коды ответов в 5.1). Профиль: `display_name` хранится без пробелов по краям (пустое только до онбординга), `avatar_url` только http(s). Тесты БД: `pnpm test:db` (встроенный Postgres, прод не трогает).
- v1.3 (2026-12-05): жеребьёвка на проде: `draw_check` (+ `blocked_member_ids`), `run_draw`, автозапуск pg_cron `auto-draw` раз в 5 минут. Письма `draw_done`/`draw_failed` подключатся вместе с очередью писем в M3.
- v1.4 (2026-12-05): на проде RPC 3.5–3.7 (пара, статусы, прогресс, чат, непрочитанное), таблицы `messages` и `chat_reads`, Realtime только `messages` (проверено вживую: получатель получает строку из 6 полей без id дарителя, посторонние ничего). Все три демо-группы готовы. `get_my_assignment` отдаёт поля получателя плоско.
- v1.5 (2026-12-05): на проде `reveal_my_pair`, `get_reveals` (плоские поля), `delete_my_account` (RPC вместо Edge Function, Q1 реализован). Проверено вживую: организатору `OWNER_MUST_TRANSFER`, после удаления войти нельзя, профиль удалён.
- v1.6 (2026-12-05): уведомления на проде: таблица `notifications` (лента + очередь писем), триггеры событий, напоминания, отправка через Brevo API из pg_cron; `mark_notifications_read`. Ждёт ключ Brevo в Vault.
- v1.7 (2026-12-05): письма уведомлений через Mailjet вместо Brevo (без своего домена, один подтверждённый отправитель); коды входа через Gmail SMTP.
- v1.8 (2026-12-06): bucket `avatars` на проде (проверено: своя папка да, чужая и аноним нет, > 2 МБ и не картинки нет, публичное чтение да).
- v1.13 (2026-12-06): бонус «Групповая складчина» (3.11): таблицы `pools`, `pool_contributions`, RPC `create_pool`, `pledge_to_pool`, `set_contribution_transferred`, `withdraw_contribution`, `set_pool_status`, `get_group_pools`, `get_pool_contributions`; получатель-участник не видит сбор для себя; новые коды ошибок `POOL_LOCKED`, `NOT_POOL_CREATOR`. Миграция `20261206065750_group_pool.sql`, на прод не применена.
- v1.12 (2026-12-06): бонус 3 «благодарность с фото»: таблица `thanks` (chat_id, body ≤ 500, photo_path `{uid}/{chat_id}.jpg`), RPC `send_thanks(p_chat_id, p_body, p_photo_path)` только для получателя чата, приватный бакет `thanks` (читают обе стороны чата), уведомление Санте `thanks_received`.
- v1.11 (2026-12-06): картинки вишлиста только из бакета `wishlist`, аватар только из нашего проекта; RPC `reset_demo()` (только демо-герой, раз в минуту), ночной сброс удаляет только группы демо-героев; демо-герои переименованы.
- v1.10 (2026-12-06): бонус 2 «Товар по ссылке»: `/api/unfurl`, новые поля `wishlist_items` (`price`, `currency`, `brand`, `specs`), код ошибки `UNFURL_FAILED`.
- v1.9 (2026-12-06): защита демо-аккаунтов (по аудиту): нельзя удалить, нельзя сменить пароль и почту; ночной сброс демо. Новый код ошибки `DEMO_ACCOUNT`.
- v1.13 (2026-12-06): бонус «Telegram-бот» (§4.2): таблица `telegram_links`, колонка `notifications.telegram_sent_at`, RPC `telegram_link_token`, `telegram_unlink` (authenticated) и `telegram_link`, `telegram_unlink_chat` (anon + секрет вебхука), вебхук `POST /api/telegram/webhook`, pg_cron `send-telegram`. Миграция `20261206065931_telegram.sql`, на прод не применена.
- v1.14 (2026-12-06): бонус «Корпоративный режим» (§3.11): группы до 500 участников (код `GROUP_FULL`), быстрая матрица жеребьёвки, таблица `group_invites`, RPC `import_group_invites`, `get_group_invites`, `remove_group_invite`. На прод не применено.
