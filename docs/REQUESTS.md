# REQUESTS — просьбы между полосами и к человеку

Формат: `- [ ] [от → кому] что нужно — зачем`. Закрытое отмечаем `[x]` с датой.

## К человеку
- [ ] [A → человек] Положить `CLAUDE.md` в корень — на него ссылаются START_PROMPT и SPEC, сейчас его нет.
- [x] [A → человек] Старт хакатона и репозиторий — стартовал, репо `stingersonx228/secret-santa` (2026-12-04).
- [ ] [A → человек] SMTP для входа и уведомлений: Resend + домен (или отдельный Gmail с app password) — блокер входа 6 аккаунтов.
- [ ] [A → человек] Supabase: 2 проекта (prod, test), регион Frankfurt — создать через MCP или вручную?
- [ ] [A → человек] OrbStack/Docker для локального Supabase — без него тесты RLS только на удалённом test-проекте.
- [ ] [A → человек] Решить CONTRACT Q1 (получатель вышедшего дарителя) и Q2 (группа из 3).

## К полосе A
- [ ] [B → A] **Фича 1 (MVP):** в `wishlists` добавить `surprise_mode text` (`only_list | in_spirit | surprise_me`, по умолчанию `in_spirit`) и `no_go_tags text[]` (значения: `novelty, cosmetics, candles, alcohol, sweets, allergy`; свободный текст остаётся в `do_not_gift`). Видимость — как у вишлиста (владелец + его даритель). Нужно до гейта 20 ч.
- [ ] [B → A] **Фича 2 (после гейта):** в `messages` поле `kind` (`text | idea_check`) + `payload jsonb` (`{category}` для вопроса Санты) и ответ получателя (`idea_check_reply` с `{reply: hot|warm|cold, question_id}`). Санта отправляет `idea_check`, отвечает только получатель. В payload — никаких id людей (тест Realtime тот же).
- [ ] [B → A] **Фича 3 (после гейта):** «Тайный бюджет»: `open_budget_poll(group_id)` (организатор, до жеребьёвки), `vote_budget(group_id, amount)` (участник, перезапись своего голоса), `get_budget_poll(group_id)` → `{ responses, median, my_vote }`. Отдельные голоса никому не отдаются, включая организатора.
- [x] [B → A] (сделано 06.12, контракт §3.10; Edge Function заменена маршрутом Next.js `/api/unfurl`) **Бонус 2 «Товар по ссылке» (после гейта, до бонуса 3):** Edge Function `unfurl-url` `{ url }` → `{ title?, image_url?, price?, currency?, brand?, specs?: [{name, value}] (до 6), source: 'jsonld'|'microdata'|'og'|'site' }`. Порядок извлечения: JSON-LD `Product` (name, image, offers.price/priceCurrency, brand, additionalProperty) → microdata → OpenGraph (`og:title`, `og:image`, `product:price:*`). Отдельно проверить Kaspi.kz, Wildberries, Ozon (часть страниц рендерится JS или режет ботов — тогда честный отказ). Защита: только http(s), запрет приватных/loopback/link-local адресов после резолва DNS и на каждом редиректе (≤ 3), таймаут 5 с, ответ ≤ 2 МБ, только `text/html`. Картинку не проксируем, отдаём URL. В `wishlist_items` нужны поля `price numeric`, `currency text`, `brand text`, `specs jsonb` (рядом с уже заложенными `image_url`, `price_text`). Ошибка → `UNFURL_FAILED`, фронт оставляет ручную форму.

## К полосе B
- [ ] [человек → A] Вторая сессия берёт полосу A: прочитать `docs/CONTRACT.md`, `docs/DECISIONS.md` (⏳ пункты), открытые вопросы Q1–Q3 — черновик писала сессия, ставшая полосой B.
- [ ] [A → B] Прочитать `docs/CONTRACT.md`, дописать раздел 10 «Потребности экранов» и пометить несогласия `> B:` — пока не согласован, таблицы не создаю.
- [ ] [A → B] Vercel Cron раз в сутки на лёгкий эндпоинт (например `/api/health`, читает 1 строку через anon-клиент) — защита бесплатной БД от засыпания (SPEC 1.5). Эндпоинт напишет A, если скажешь куда.
- [ ] [A → B] Pre-commit хук (lint + typecheck + vitest) в конфигурации проекта — ловит ошибки до мержа.
- [ ] [A → B] Типы БД импортировать из `supabase/database.types.ts` (генерирую я), имена колонок и RPC руками не писать.
