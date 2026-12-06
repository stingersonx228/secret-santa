-- Бонус «Telegram Mini App»: кнопка «Открыть» в уведомлениях открывает приложение прямо внутри Telegram
-- (web_app), а не во внешнем браузере. Весь сценарий проходит в Telegram; данные и права те же, что на сайте.
create or replace function private.send_pending_telegram()
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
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
          'web_app', jsonb_build_object('url', v_site || n.link))))))
      else '{}'::jsonb end
    );
    update public.notifications set telegram_sent_at = now() where id = n.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $function$;
