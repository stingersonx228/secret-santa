-- Письма через Mailjet API вместо Brevo: Mailjet шлёт с одного подтверждённого адреса без своего домена.
-- Ключи в Supabase Vault: mailjet_api_key, mailjet_secret_key, mail_sender_email; опционально site_url.

-- Заголовок Basic. encode(..., 'base64') режет строку переводами каждые 76 символов, их убираем.
create function private.basic_auth(p_user text, p_pass text) returns text
language sql immutable set search_path = '' as $$
  select 'Basic ' || replace(encode(convert_to(p_user || ':' || p_pass, 'UTF8'), 'base64'), E'\n', '')
$$;

-- shortcut: pg_net шлёт без ожидания ответа, письмо считается отправленным после постановки запроса;
--   если Mailjet ответил ошибкой, повтора нет. Смотреть net._http_response, если письма начнут теряться.
create or replace function private.send_pending_emails() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_secret text;
  v_from text;
  v_site text;
  v_count int := 0;
  n record;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'mailjet_api_key';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'mailjet_secret_key';
  select decrypted_secret into v_from from vault.decrypted_secrets where name = 'mail_sender_email';
  select coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'site_url'), 'https://secret-santa-tau-liard.vercel.app')
  into v_site;
  if v_key is null or v_secret is null or v_from is null then return 0; end if;

  for n in
    select x.id, x.title, x.body, x.link, u.email, coalesce(p.locale, 'ru') as locale
    from public.notifications x
    join auth.users u on u.id = x.user_id
    left join public.profiles p on p.id = x.user_id
    where x.email_sent_at is null and x.email_attempts < 3 and x.created_at > now() - interval '1 day'
      and u.email is not null and u.email not like '%@demo.santa.test'
    order by x.created_at
    limit 50
    for update of x skip locked
  loop
    perform net.http_post(
      url := 'https://api.mailjet.com/v3.1/send',
      headers := jsonb_build_object('authorization', private.basic_auth(v_key, v_secret), 'content-type', 'application/json'),
      body := jsonb_build_object('Messages', jsonb_build_array(jsonb_build_object(
        'From', jsonb_build_object('Email', v_from,
          'Name', case n.locale when 'en' then 'Secret Santa' when 'kk' then 'Құпия Санта' else 'Тайный Санта' end),
        'To', jsonb_build_array(jsonb_build_object('Email', n.email)),
        'Subject', n.title,
        'TextPart', n.body || case when n.link is not null then E'\n\n' || v_site || n.link else '' end,
        'HTMLPart',
          '<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a">'
          || '<h2 style="margin:0 0 12px">' || private.html_escape(n.title) || '</h2>'
          || '<p style="margin:0 0 20px">' || private.html_escape(n.body) || '</p>'
          || case when n.link is not null then
               '<p><a href="' || private.html_escape(v_site || n.link) || '" style="background:#b3261e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">'
               || case n.locale when 'en' then 'Open' when 'kk' then 'Ашу' else 'Открыть' end || '</a></p>'
             else '' end
          || '</div>'
      )))
    );
    update public.notifications set email_sent_at = now(), email_attempts = email_attempts + 1 where id = n.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke execute on function private.basic_auth(text, text), private.send_pending_emails() from public, anon, authenticated;
