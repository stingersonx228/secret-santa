# Репозитории других команд (срез 2026-12-05, около 15:30 UTC)

Источник: поиск GitHub по публичным репозиториям, созданным 2026-12-04 и позже. Читали только через `gh api`, ничего не клонировали.

## Краткий вывод

- Всего по запросам 341 уникальный репозиторий, из них по нашему треку («Тайный Санта», то же ТЗ, RU/KZ) около 25. Ещё около 12 относятся к игровому треку того же хакатона (Ayaz Ata, Щелкунчик), их не разбирали. Наш репозиторий `stingersonx228/secret-santa` найден и исключён.
- Самый сильный соперник `Ibrakazah/secret-santa-kz`: 108 коммитов, живое демо, 418 тестов (среди них дифференциальный тест анонимности), RU/KZ/EN, Telegram Mini App, парсер Kaspi/WB, ИИ с замером качества, почти все бонусы ТЗ. Дальше идут `worldgay/santa-secret` (наш стек: Next.js + Supabase + Vercel, тесты RLS), `iTappii/mystary_claus` и `saynzz/Secret-Santa`.
- Почти все сильные команды закрыли ядро ТЗ и бонусы: Telegram-бот или Mini App, три языка, парсер маркетплейсов, ИИ-идеи, складчину. Набор фич перестал отличать проекты друг от друга.
- Чему стоит поучиться: таблица «требование ТЗ → код → тест» в README, демо «попробовать за минуту» с ботами-участниками, дифференциальный тест анонимности, понятное сообщение о невозможной жеребьёвке (условие Холла называет, кому не хватает получателей), удаление аккаунта без перетасовки пар, прокси картинок вишлиста.
- Где у нас преимущество: «Тайного бюджета» (анонимная медиана) нет ни у кого. Визуальная концепция (ночной лес, гирлянда подсвечивает интерфейс) не похожа ни на одну: у остальных снег, конфетти, северное сияние. Плюс тест полноты переводов. Но «Насколько удивлять» уже есть у `dama016/-` (режим на уровне группы), а близкий к «Горячо, холодно» «Эльф-разведчик» есть у `Ibrakazah` и `ulykbek11`.
- Главный риск: по коду мы заметно позади (21 коммит, в `main` только каркас фронта, бэкенда нет). Лидеры уже показывают рабочий сквозной сценарий на живом демо.

## Таблица репозиториев

Даты в UTC, формат ММ-ДД ЧЧ:ММ. Звёзд нет ни у кого, кроме оговорённых. «Тесты» означает число тестовых файлов в дереве.

| # | Репозиторий | Создан | Push | Коммиты | Стек | Деплой | Тесты | Уровень |
|---|---|---|---|---|---|---|---|---|
| 1 | [Ibrakazah/secret-santa-kz](https://github.com/Ibrakazah/secret-santa-kz) | 12-04 11:30 | 12-05 09:59 | 108 | React + Vite, Hono, Postgres (Neon / PGlite), Drizzle, Vercel | [demo](https://secret-santa-kz.vercel.app), 200 | 31 | рабочий MVP+ |
| 2 | [worldgay/santa-secret](https://github.com/worldgay/santa-secret) | 12-04 12:49 | 12-05 14:18 | 55 | Next.js App Router, shadcn/ui, Supabase (Auth, Storage, RLS), Vercel Cron, Brevo | [demo](https://santa-secret-lyart.vercel.app), 200 | 5 | рабочий MVP |
| 3 | [iTappii/mystary_claus](https://github.com/iTappii/mystary_claus) | 12-04 20:27 | 12-05 15:27 | 15 | pnpm-монорепо: React 19 + Vite, Fastify, Prisma + Postgres, Socket.IO, grammY | [demo](https://mystary-claus.vercel.app), 200; API на Render | 16 | рабочий MVP |
| 4 | [saynzz/Secret-Santa](https://github.com/saynzz/Secret-Santa) | 12-04 10:16 | 12-05 14:22 | 9 (крупные) | React 18 + Vite, Fastify 5, Drizzle + Postgres 16, Socket.IO | [Railway](https://secret-santa-production-98e572fb.up.railway.app), 200 | 4 | рабочий MVP |
| 5 | [Kebra1/Secretsanta](https://github.com/Kebra1/Secretsanta) | 12-04 18:36 | 12-05 14:05 | 34 | FastAPI, чистый JS, Postgres (Neon) / SQLite, Telegram Mini App | [Vercel](https://secretsanta-ks-1fc1.vercel.app), 302 | 11 | рабочий MVP |
| 6 | [sayorauu/chrhackathon](https://github.com/sayorauu/chrhackathon) | 12-04 18:07 | 12-05 14:50 | 25 | Node 22 + `node:sqlite`, чистый HTML/JS | [Railway](https://chrhackathon-production.up.railway.app), 200 | 6 (29 тестов) | рабочий MVP |
| 7 | [ulykbek11/christmashack](https://github.com/ulykbek11/christmashack) | 12-05 14:40 | 12-05 15:13 | 8 | Vite + React, Supabase (RLS, Realtime), Vercel functions, AI SDK | нет в README | 4 | похоже на MVP, репозиторий перенесён сегодня |
| 8 | [Aiymkoos/secret-santa-backend](https://github.com/Aiymkoos/secret-santa-backend) | 12-04 12:24 | 12-05 11:45 | 9 | FastAPI, SQLAlchemy, Alembic, Postgres, Docker, воркер | нет | 7 | частично: только бэкенд |
| 9 | [Sultan-Bakhytzhanov/secret-santa](https://github.com/Sultan-Bakhytzhanov/secret-santa) | 12-05 11:55 | 12-05 14:37 | 12 | React + Vite, Express, SQLite, SSE, Railway | нет ссылки | 6 | частично, близко к MVP |
| 10 | [dama016/-](https://github.com/dama016/-) | 12-04 13:45 | 12-04 15:46 | 4 | React 19 + Vite, Fastify 5, Prisma + Postgres, WebSocket, Render + Neon | нет ссылки | 2 | каркас с заявкой на MVP |
| 11 | [zhanybekzh/secret-santa](https://github.com/zhanybekzh/secret-santa) | 12-04 02:55 | 12-04 07:23 | 10 | Next.js 16, Prisma 7 + Supabase Postgres, Resend, вход по коду из письма | [demo](https://secret-santa-taupe-mu.vercel.app), 200 | 1 | частично, заброшен 12-04 утром |
| 12 | [akilary/hushly](https://github.com/akilary/hushly) | 12-04 10:43 | 12-05 14:49 | 48 | Flask, Jinja2 + HTMX, daisyUI, Supabase Postgres | нет | 18 | каркас: группы и приглашения, остальное в планах |
| 13 | [Emil-szr/secret-santa](https://github.com/Emil-szr/secret-santa) | 12-05 10:01 | 12-05 12:40 | 4 | React + Vite, Node, SQLite, Docker, Railway | нет ссылки | 4 | частично |
| 14 | [aahhaha/santa-circle](https://github.com/aahhaha/santa-circle) | 12-04 14:56 | 12-05 10:40 | 6 | Node 24, SQLite, чистый JS, Docker | нет | 2 | частично |
| 15 | [xromen/SantaGame](https://github.com/xromen/SantaGame) | 12-04 23:06 | 12-05 11:19 | 5 | Go API, React SPA, Postgres, Caddy, self-hosted CI | свой сервер | 3 | частично |
| 16 | [albqqd/Christmas-Hackathon-2.0](https://github.com/albqqd/Christmas-Hackathon-2.0) (и v1) | 12-05 14:55 | 12-05 15:23 | 3 | Next.js App Router, Supabase (необязательно) | нет | 0 | каркас, файлы загружены через веб |
| 17 | [MrFeoder/tainyi-santa](https://github.com/MrFeoder/tainyi-santa) | 12-05 08:18 | 12-05 08:43 | 14 | статичный сайт + Firebase (Auth, Firestore rules) | GitHub Pages | есть | простой MVP |
| 18 | [imkita339-afk/it-yolka-2027](https://github.com/imkita339-afk/it-yolka-2027) | 12-04 12:13 | 12-05 09:44 | 6 | Next.js / Vinext, Cloudflare Workers + D1 | [Pages](https://imkita339-afk.github.io/it-yolka-2027/), 200 | есть | другой продукт: сайт корпоратива с Сантой внутри |
| 19 | [maxim52532/brbrbrpatapim](https://github.com/maxim52532/brbrbrpatapim) | 12-04 20:30 | 12-05 02:56 | 1 | Python бэкенд + фронт, SQLite, локальный Mini App через cloudflared | нет | ? | частично |
| 20 | [MaximUmk4/SecretSanta](https://github.com/MaximUmk4/SecretSanta) | 12-05 13:57 | 12-05 15:19 | 8 | Flask, SQLAlchemy, Postgres, Procfile | нет | 0 | каркас |
| 21 | [ssardorbekofficial-crypto/secret-santa-bot](https://github.com/ssardorbekofficial-crypto/secret-santa-bot) | 12-05 09:11 | 12-05 11:46 | 25 | Python, aiogram 3, SQLite, Render | бот | 0 | только Telegram-бот на узбекском |
| 22 | [lilbananaman13524/santa_bot_by_banana](https://github.com/lilbananaman13524/santa_bot_by_banana) | 12-04 23:24 | 12-04 23:34 | 1 | Node 24, встроенный SQLite | нет | есть | частично, комнаты по коду |
| 23 | [Ddannass/secret-santa](https://github.com/Ddannass/secret-santa) | 12-05 12:31 | 12-05 12:31 | 1 | один `index.html` | нет | 0 | каркас |
| 24 | [VoronRD/secretsanta](https://github.com/VoronRD/secretsanta) | 12-04 07:26 | 12-04 08:46 | 5 | Node, `server.js`, `setup.sh` | нет | 0 | каркас |
| 25 | [zetka20001-tech/Secret-Santa](https://github.com/zetka20001-tech/Secret-Santa) | 12-04 21:45 | 12-04 22:52 | 4 | один `index.html` + zip | нет | 0 | каркас |

Пустые или только с README: `Ramil3455/Secret-santa-ittop`, `maxim52532/Hackathon_Secret-Santa`, `itzlayz/christmas-hackathon`, `aidanatkk/Christmas-Hackathon`, `madiba077/secret-santa`, `Alibel56/secret-santa` (заготовка Gradle).

Игровой трек того же хакатона (не разбирали): `rusisg/hackathon-christmas`, `sas1k00/terricon`, `Trench11/ayaz-ata-karaganda`, `menomarmyn/ayaz`, `KSKBLLT/ayaz-rush`, `Natalidae/nutcracker-snow`, `alf0bank/nutcracker-heart-of-winter`, `dulatulyn/ChristmasHackathonGame`, `aakhmaa/Christmas-Hackathon-GameDev`, `nurtas-zhanat/christmas-gamedev-hackathon-81`, `tkhmavu/Christmas-Hackathon`, `yerassylkm/christmas_hackathon`.

### Покрытие ТЗ у лидеров (по README и дереву файлов)

| Фича | Ibrakazah | worldgay | iTappii | saynzz | Kebra1 | sayorauu | ulykbek11 |
|---|---|---|---|---|---|---|---|
| Вишлист + «не дарить» + размеры | да | да | да | да | да | да | частично |
| Жеребьёвка с исключениями, понятная ошибка | да, Кун + Холл | да, Кун | да, `FOR UPDATE` | да | да, личные исключения | да, Кун | да, Кун |
| Анонимный чат | да, без автора в ответе | да, `SECURITY DEFINER` | да, Socket.IO | да, realtime | да | да | да, Realtime |
| Раскрытие | одновременное в `revealAt` | 3 режима | ручное / крон, 3D | карточки по одной | по согласию Санты | голосование большинства | список + история |
| Уведомления | TG + лента + напоминания | email + TG | TG, лента, email | TG + сайт | TG | TG + сайт | TG-бот |
| RU / KZ / EN | да | да | да | да | нет | да | нет |
| Удаление аккаунта | да, пары не меняются | да | да | да | да, пары склеиваются | да, с паролем | да |
| Тесты прав и анонимности | дифференциальный тест | `tests/rls.test.ts` | `anonymity.test.ts` | нет | частично | проверка утечек | нет |
| Telegram Mini App | да | да | да | вход через TG | да, основа | нет | да, основа |
| Парсер маркетплейсов | Kaspi через KZ-ретранслятор, WB | OG-превью | Kaspi / WB / Ozon | Kaspi / WB / Ozon | ссылки на поиск Kaspi | Open Graph | Kaspi / Ozon / WB |
| ИИ-идеи подарка | да, с eval | нет | DeepSeek, function calling | да | Gemini | да | AI SDK |
| Складчина / доставка без адреса | обе | нет | ПВЗ | AES-адрес + демо-перевозчик | адрес | складчина | нет |

## Разбор топ-5

### 1. Ibrakazah/secret-santa-kz (самый сильный)

- **Что есть в коде:** 276 файлов, 31 тестовый файл (`tests/anonymity.test.ts`, `tests/draw.test.ts` и другие), ADR в `docs/DECISIONS.md` (больше 40 решений), контракт API на zod в `src/shared/api.ts`, переводы `src/web/i18n/kk.ts`, CI с gitleaks.
- **Сильнее нас:**
  - Дифференциальный тест анонимности: один сценарий прогоняют с двумя разными жеребьёвками и сравнивают все ответы API и все сообщения в Telegram для каждого участника.
  - Демо «Попробовать за минуту»: личная группа с 5 ботами, жюри проходит весь цикл в одном окне.
  - Казахстанский рынок: цены в тенге, Kaspi через ретранслятор на ноутбуке в KZ, Flip, Sulpak, Технодом.
  - ИИ-идеи с гардрейлами (бюджет, «не дарить») и замером на 25 кейсах. Модель получает вишлист без имён.
  - Мелочи приватности: прокси картинок, чтобы владелец сервера не увидел IP Санты; одинаковый 404 для чужой и несуществующей группы; предупреждение про группу из 3.
  - Сверх ТЗ: открытка 9:16 для сторис, корпоративный режим с импортом из Excel, «Эльф-разведчик» (ИИ прячет вопрос Санты в анкету из трёх).
- **Слабее / чего нет:** фронт на Vite SPA, своей визуальной идеи не видно (снег и SVG-аватары). Нет анонимного обсуждения бюджета. Демо-аккаунты общие, их пары не секретны (сами пишут об этом).

### 2. worldgay/santa-secret (тот же стек, что у нас)

- **Что есть в коде:** Next.js с `proxy.ts` (Next 16), 7 миграций в `supabase/migrations/`, `tests/rls.test.ts` на локальной базе, `lib/draw.ts` с тестом, `DESIGN.md`.
- **Сильнее нас:** готовая схема RLS под наше же ТЗ. Пары читаются только по `giver_id = auth.uid()`, политики для организатора нет, `GRANT UPDATE (col, …)` по колонкам, чат получателя через `SECURITY DEFINER` без id дарителя, прогресс через функцию со счётчиками. Три режима раскрытия, включая «каждый узнаёт только своего Санту». Тёмная и светлая тема. Telegram Mini App с сессией внутри Telegram.
- **Чего нет:** ИИ, складчины, доставки. Дизайн: снег и 3D-гирлянда, качающаяся при прокрутке (это близко к нашей теме гирлянды, стоит учесть).
- **Вывод для нас:** их миграции и `rls.test.ts` полезно сверить с нашим `docs/CONTRACT.md` как чек-лист. Код не копируем.

### 3. iTappii/mystary_claus

- **Что есть в коде:** монорепо `apps/web`, `apps/api`, `packages/shared`, 16 тестовых файлов (анонимность, безопасность маршрутов, сокеты, планировщик, паритет i18n), Dockerfile, CI, Render + Vercel.
- **Сильнее нас:** продакшен-обвязка: JWT с отзывом через `tokenVersion`, rate limit, CSP, SSRF-защита с пиннингом IP, advisory lock для крона. Два чат-канала в реальном времени. ИИ-помощник вишлиста в split-view. Анонимная доставка через ПВЗ с трек-номером. Раскрытие с 3D-открытием подарка и «доской детектива».
- **Чего нет:** доказательств анонимности на уровне базы (защищает только API). Дизайн тяжёлый: Framer Motion + 3D, на слабых телефонах может тормозить.

### 4. saynzz/Secret-Santa (Terricon Valley, указали хакатон в описании)

- **Что есть в коде:** `backend/` + `frontend/`, тесты `deliveryCrypto`, `draw`, `giftIdeas`, `linkPreview`, `i18n/kk.json`, Docker, Railway и Render.
- **Сильнее нас:** продуктовая идея «две системы обмена».
  - Офис: Санта видит только код вида `AB-23`, подписывает им коробку и приносит её в место вручения. Получатель узнаёт код по таймеру.
  - Иногородние: адрес шифруется AES-256-GCM, Санта видит только город и получает код сдачи посылки.
  - Плюс до 5 магазинов на одно желание, вход через Telegram в одно касание, бот поддержки с пересылкой в чат команды, страница помощи на трёх языках.
- **Чего нет:** тестов прав и анонимности (только алгоритм и утилиты). Перевозчик демонстрационный. История коммитов из 9 «upd», судить по ней о качестве трудно.

### 5. Kebra1/Secretsanta (Qūpia Santa)

- **Что есть в коде:** FastAPI, 8 миграций, тесты `test_auth`, `test_groups`, `test_chats`, `test_ai_fallback`, таблица `audit_log`.
- **Сильнее нас:** Telegram Mini App как основной вход. Токен сессии хранится только в памяти, потому что cookie ненадёжны в web.telegram.org. Личные исключения участника: при 4-5 участниках одно, от 6 два, видит только он сам. Черновик желания сохраняется локально. Много UX-итераций «по отзывам».
- **Чего нет:** KZ/EN нет. Пары и адрес лежат открытым текстом (признают сами). Удаление аккаунта после жеребьёвки меняет пары.

### Ещё стоит знать

- `zhanybekzh/secret-santa`: ИИ переписывает сообщения анонимного чата, чтобы Санту не узнали по стилю письма. Хорошая идея для анонимности, больше ни у кого нет.
- `dama016/-`: режим группы «Точно в цель / Подсказки / Сюрприз» почти совпадает с нашей фичей «Насколько удивлять». У нас режим выбирает каждый участник для себя, это и стоит подчеркнуть в питче.
- `sayorauu/chrhackathon`: раскрытие по голосованию большинства, готовые вопросы в анонимном чате, отметка «очень хочу».
- `ulykbek11/christmashack`: в групповом чате Telegram `/santa` создаёт обмен, `/draw` запускает жребий. Блок «Что видит организатор» показывает сырой `select` по парам прямо в интерфейсе: наглядное доказательство анонимности для жюри.
- `Sultan-Bakhytzhanov/secret-santa`: реакции на сообщения, общий чат группы, SSE, поддержка через Telegram.

## Использованные запросы

Все через `gh api "search/repositories?q=<запрос>+created:>=2026-12-04&sort=updated&per_page=100"`. Где результатов больше 100, брали страницы 2-3.

По имени и описанию:
`secret santa` (111), `secret-santa` (113), `secret_santa` (111), `secretsanta` (14), `secret santa app` (7), `secretsanta app` (0), `тайный санта` (7), `тайный` (7), `christmas hackathon` (17), `christmas-hackathon` (17), `xmas hackathon` (0), `santa hackathon` (3), `gift exchange` (12), `обмен подарками` (2), `kris kringle` (0), `white elephant` (4), `santa` (269), `santa gift` (13), `christmas gift` (34), `wishlist santa` (3), `anonymous gift` (1), `новогодний` (8), `dedmoroz` (3), `дед мороз` (0), `santa draw` (6), `terricon` (2), `terricon valley` (1), `astana hackathon` (0), `жеребьёвка` (1), `жеребьевка` (0), `вишлист` (2).

По README:
`тайный санта in:readme` (21), `санта in:readme` (31), `secret santa in:readme language:TypeScript` (34), `hackathon secret santa in:readme` (3).

Для каждого кандидата: `gh api repos/<r>` (метаданные), `repos/<r>/commits` (число коммитов по заголовку Link, последние сообщения), `repos/<r>/contents`, `repos/<r>/readme`, `repos/<r>/git/trees/<branch>?recursive=1` (тесты, миграции, i18n). Доступность демо проверяли одним HTTP-запросом.
