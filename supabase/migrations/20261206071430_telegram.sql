-- Бонус «Telegram-бот»: уведомления в Telegram и привязка аккаунта (контракт §4.2).
-- Привязка: пользователь берёт одноразовый токен (telegram_link_token), открывает t.me/<бот>?start=<токен>,
-- вебхук бота на Vercel вызывает telegram_link с секретом вебхука. service_role нет, поэтому telegram_link
-- и telegram_unlink_chat открыты роли anon, но без секрета вебхука (Vault telegram_webhook_secret) ничего не делают,
-- а привязать можно только по живому токену: 64 hex-символа (244 бита случайности), 15 минут, один раз.
-- В базе лежит только sha256 токена. Отправка как у писем: pg_cron раз в минуту, pg_net, токен бота в Vault.
-- Нет токена бота или секрета в Vault — бот выключен, остальное работает.

-- ---------------------------------------------------------------- таблицы

create table public.telegram_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  chat_id bigint not null unique check (chat_id > 0),
  linked_at timestamptz not null default now()
);

alter table public.telegram_links enable row level security;
revoke all on public.telegram_links from anon, authenticated;
-- Клиенту нужно только «подключено ли»: chat_id не отдаём даже владельцу.
grant select (user_id, linked_at) on public.telegram_links to authenticated;
create policy telegram_links_own on public.telegram_links for select to authenticated using (user_id = auth.uid());

create table private.telegram_link_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);
create index telegram_link_tokens_user_idx on private.telegram_link_tokens (user_id);

alter table private.telegram_link_tokens enable row level security;
revoke all on private.telegram_link_tokens from public, anon, authenticated;

-- Отдельная метка отправки в Telegram, email_sent_at не трогаем.
alter table public.notifications add column telegram_sent_at timestamptz;
create index notifications_telegram_queue_idx on public.notifications (created_at) where telegram_sent_at is null;

-- ---------------------------------------------------------------- помощники

-- Секрет из Vault или null. На стенде без Vault — тоже null, то есть «выключено».
create function private.vault_secret(p_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_name;
  return nullif(btrim(v), '');
exception when undefined_table or invalid_schema_name then
  return null;
end $$;

-- Вызов пришёл от нашего вебхука: секрет совпадает с Vault telegram_webhook_secret (не короче 16 символов).
create function private.telegram_require_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v text := private.vault_secret('telegram_webhook_secret');
begin
  if v is null or char_length(v) < 16 or p_secret is distinct from v then
    perform private.err('NOT_AUTHENTICATED', 'telegram_secret');
  end if;
end $$;

create function private.telegram_token_hash(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(pg_catalog.sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

-- ---------------------------------------------------------------- RPC для профиля (authenticated)

-- Новый токен привязки. Прежние токены пользователя гаснут, просроченные чужие подчищаются.
create function public.telegram_link_token() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from private.telegram_link_tokens where user_id = v_uid or expires_at < now();
  insert into private.telegram_link_tokens (token_hash, user_id, expires_at)
  values (private.telegram_token_hash(v_token), v_uid, now() + interval '15 minutes');
  return v_token;
end $$;

-- Отключить Telegram из профиля. true — привязка была.
create function public.telegram_unlink() returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.require_auth();
begin
  delete from private.telegram_link_tokens where user_id = v_uid;
  delete from public.telegram_links where user_id = v_uid;
  return found;
end $$;

-- ---------------------------------------------------------------- RPC для вебхука (anon + секрет)

-- /start <токен>: привязать чат к владельцу токена. Возвращает язык профиля для ответа бота.
-- Один чат — один аккаунт: если чат был привязан к другому аккаунту, та привязка снимается.
create function public.telegram_link(p_secret text, p_token text, p_chat_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_locale text;
begin
  perform private.telegram_require_secret(p_secret);
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then perform private.err('VALIDATION_FAILED', 'token'); end if;
  if p_chat_id is null or p_chat_id <= 0 then perform private.err('VALIDATION_FAILED', 'chat_id'); end if;

  delete from private.telegram_link_tokens
  where token_hash = private.telegram_token_hash(p_token) and expires_at > now()
  returning user_id into v_uid;
  if v_uid is null then perform private.err('NOT_FOUND'); end if;

  delete from public.telegram_links where chat_id = p_chat_id and user_id <> v_uid;
  insert into public.telegram_links (user_id, chat_id) values (v_uid, p_chat_id)
  on conflict (user_id) do update set chat_id = excluded.chat_id, linked_at = now();

  select p.locale into v_locale from public.profiles p where p.id = v_uid;
  return coalesce(v_locale, 'ru');
end $$;

-- /stop: отвязать чат. Возвращает язык профиля или null, если чат не был привязан.
create function public.telegram_unlink_chat(p_secret text, p_chat_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_locale text;
begin
  perform private.telegram_require_secret(p_secret);
  if p_chat_id is null or p_chat_id <= 0 then perform private.err('VALIDATION_FAILED', 'chat_id'); end if;
  delete from public.telegram_links where chat_id = p_chat_id returning user_id into v_uid;
  if v_uid is null then return null; end if;
  select p.locale into v_locale from public.profiles p where p.id = v_uid;
  return coalesce(v_locale, 'ru');
end $$;

-- ---------------------------------------------------------------- отправка

-- Раз в минуту: до 50 неотправленных уведомлений за сутки тем, кто подключил Telegram.
-- Старые уведомления (до привязки) не шлём. Текст тот же, что в ленте: анонимный, без пар.
-- shortcut: pg_net шлёт без ожидания ответа, как письма; если Telegram ответил ошибкой
--   (пользователь заблокировал бота), повтора нет. Смотреть net._http_response.
create function private.send_pending_telegram() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := private.vault_secret('telegram_bot_token');
  v_site text := rtrim(coalesce(private.vault_secret('site_url'), 'https://secret-santa-tau-liard.vercel.app'), '/');
  v_count int := 0;
  n record;
begin
  if v_token is null then return 0; end if;

  for n in
    select x.id, x.title, x.body, x.link, l.chat_id, coalesce(p.locale, 'ru') as locale
    from public.notifications x
    join public.telegram_links l on l.user_id = x.user_id
    left join public.profiles p on p.id = x.user_id
    where x.telegram_sent_at is null and x.created_at > now() - interval '1 day' and x.created_at >= l.linked_at
    order by x.created_at
    limit 50
    for update of x skip locked
  loop
    perform net.http_post(
      url := 'https://api.telegram.org/bot' || v_token || '/sendMessage',
      headers := jsonb_build_object('content-type', 'application/json'),
      body := jsonb_build_object(
        'chat_id', n.chat_id,
        'parse_mode', 'HTML',
        'text', '<b>' || private.html_escape(n.title) || '</b>' || E'\n' || private.html_escape(n.body),
        'link_preview_options', jsonb_build_object('is_disabled', true)
      ) || case when n.link is not null and n.link like '/%' then jsonb_build_object(
        'reply_markup', jsonb_build_object('inline_keyboard', jsonb_build_array(jsonb_build_array(jsonb_build_object(
          'text', case n.locale when 'en' then 'Open' when 'kk' then 'Ашу' else 'Открыть' end,
          'url', v_site || n.link)))))
      else '{}'::jsonb end
    );
    update public.notifications set telegram_sent_at = now() where id = n.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- права и расписание

revoke execute on function private.vault_secret(text), private.telegram_require_secret(text),
  private.telegram_token_hash(text), private.send_pending_telegram() from public, anon, authenticated;
revoke execute on function public.telegram_link_token(), public.telegram_unlink(),
  public.telegram_link(text, text, bigint), public.telegram_unlink_chat(text, bigint) from public, anon, authenticated;
grant execute on function public.telegram_link_token(), public.telegram_unlink() to authenticated;
grant execute on function public.telegram_link(text, text, bigint), public.telegram_unlink_chat(text, bigint) to anon;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('send-telegram', '* * * * *', 'select private.send_pending_telegram()');
  end if;
end $$;
