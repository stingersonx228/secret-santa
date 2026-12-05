# STATUS — где мы сейчас

Обновляется при каждом мерже. Формат: готово / в работе / сломано / дальше.

> 2026-12-04: смена полос. Черновик контракта написан этой сессией, но полоса A (бэкенд, `supabase/`, `docs/CONTRACT.md`) теперь у второй сессии. Эта сессия — полоса B (фронт + идеи для 3 фич).

## Полоса A (бэкенд) — основная сессия Claude, `feat/backend` (обновлено 05.12 23:50)
- **Готово и на проде** (Supabase `qbqnyujgkdqlrweylwmr`, всё в `main`): схема и RLS; RPC групп, вишлиста, исключений; жеребьёвка (равномерная, исключения, понятная ошибка, автозапуск pg_cron); пара, статусы, прогресс; анонимный чат + Realtime; раскрытие; `delete_my_account`; уведомления (лента `notifications` + письма через Mailjet); демо-вход `POST /api/demo/login` и три демо-группы. Контракт `docs/CONTRACT.md` v1.7, типы `supabase/database.types.ts`.
- **Проверки:** `pnpm test:db` (6 сценариев на встроенном Postgres: права, анонимность, жеребьёвка, чат, удаление, уведомления).
- **Сломано:** письма с адреса `@gmail.com` через Mailjet часто падают в спам; лечится поддоменом с SPF/DKIM (за человеком). Жюри входит через демо-вход.
- **Дальше:** аватары в Storage, дифференциальный тест анонимности, бонусы после гейта.

## Полоса B1 (вход и группы) — взяла основная сессия Claude, `feat/screens-groups` (06.12 00:30)
- **Готово:** `/login` (код из почты + «Войти как…»), `/onboarding` (имя), `/groups` (мои группы, вступить по коду), `/groups/new`, `/join` и `/join/<код>` с возвратом после входа, `/groups/[groupId]` (бюджет, даты, приглашение, участники, исключить, передать роль, выйти), `wishlist`, `exclusions`, `settings` (правка, удаление), `/profile` (имя, аватар, язык, выход, удаление аккаунта). ru/kk/en. Проверено в браузере против прода демо-героями.
- **Общее для всех экранов:** `src/lib/supabase/{client,server}.ts` (server с `try/catch` в `setAll`), `src/proxy.ts` (обновление сессии), `src/lib/errors.ts` (`errorCode`, `safeNext`), `src/components/useErrorText.ts`, `src/components/AppHeader.tsx`, layout группы `src/app/groups/[groupId]/layout.tsx` с вкладками `GroupNav` (там уже есть вкладки B2: draw, gift, santa, progress, reveal).
- **B2, как влить `feat/screens-game` без боли:** `git pull --rebase origin main`. Конфликты будут в `src/lib/supabase/*.ts`, `src/app/groups/[groupId]/layout.tsx` и `messages/*.json`. Бери версию из `main` для supabase-клиентов и layout, свой `GroupTabs` удали (вкладки уже в `GroupNav`). В `messages/*.json` оставь оба набора ключей. Ошибки показывай через `useErrorText()` (тексты `errors.*` уже есть на трёх языках).

## Git: если пуш не проходит
1. **`403` / `Permission denied` / `Repository not found`.** Ты не принял приглашение в репозиторий: открой https://github.com/stingersonx228/secret-santa/invitations и нажми Accept. (05.12: `eroxa090` ещё не принял.)
2. **`rejected … (fetch first)` или `non-fast-forward`.** В ветке на GitHub есть коммиты, которых нет у тебя (в `main` за вечер влито 8 PR). Сделай `git pull --rebase origin <ветка>`, поправь конфликты, потом `git push`. Не делай `git push --force` в `main`.
3. **`Support for password authentication was removed`.** Пароль GitHub для git не работает: войди через `gh auth login` или создай токен (Settings → Developer settings → Personal access tokens) и используй его вместо пароля.
4. **Не пушь прямо в `main`.** Своя ветка (`feat/screens-groups`, `feat/screens-game`, `feat/shell`) → PR → слияние. `main` = прод, каждый пуш туда сразу деплоится на Vercel.

## Полоса B (фронтенд) — эта сессия
- **Готово:** репозиторий; каркас Next.js 16.5 (App Router, TS strict, Tailwind 4, ESLint); Vitest + Playwright (mobile + desktop) со smoke-тестами; `.env.example`; Vercel подключён к GitHub, push в `main` = прод-деплой.
- **Прод:** https://secret-santa-tau-liard.vercel.app
- **Проверки:** `pnpm check` (lint + typecheck + unit), `pnpm e2e`.
- **Готово (фаза 0):** i18n ru/kk/en (next-intl, язык по браузеру, переключатель, тест полноты каталогов); дизайн-система (токены, Alegreya + Onest с казахскими буквами, Button/Card/Field/StateMessage/Spinner, иконки); первый экран; локализованные 404 / ошибка / загрузка; e2e на язык.
- **Переделать:** визуальный дизайн забракован человеком (выглядит шаблонно). Новое направление от человека: дизайн, связанный с анимацией гирлянды, которая подсвечивает элементы интерфейса. Начинаем 2026-12-05. Инфраструктура (токены, шрифты, i18n, компоненты как API) остаётся, меняется визуальный слой.
- **Дальше:** раздел 10 контракта; экраны по порядку START_PROMPT (вход → профиль → группы → вишлист…) — данные подключаю после согласования контракта.
