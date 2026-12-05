-- Уведомления (контракт §4, SPEC 3.8): одна таблица служит лентой в приложении и очередью писем.
-- События ловятся триггерами, поэтому функции жеребьёвки и чата не меняются.
-- Письма уходят через Brevo API (pg_net), ключ лежит в Supabase Vault. Нет ключа — нет писем, лента работает.
-- Анонимность: в строке уведомления получателя нет ни одного id дарителя (ключ повтора строится из chat_id).

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  group_id uuid references public.groups (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  link text,
  dedupe_key text not null unique,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  email_sent_at timestamptz,
  email_attempts int not null default 0
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_email_queue_idx on public.notifications (created_at) where email_sent_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- тексты на трёх языках

create function private.notification_text(p_kind text, p_locale text, out title text, out body text)
language sql immutable set search_path = '' as $$
  select t.title, t.body from (values
    ('draw_done', 'ru', 'Жеребьёвка проведена', 'В группе «{group}» прошла жеребьёвка. Узнайте, кому вы дарите подарок.'),
    ('draw_done', 'en', 'The draw is done', 'The draw in “{group}” is done. See who you are giving a gift to.'),
    ('draw_done', 'kk', 'Жеребе тартылды', '«{group}» тобында жеребе тартылды. Кімге сыйлық беретініңізді біліңіз.'),
    ('draw_failed', 'ru', 'Жеребьёвка не состоялась', 'Автоматическая жеребьёвка в группе «{group}» невозможна с текущими исключениями. Уберите часть исключений и запустите её снова.'),
    ('draw_failed', 'en', 'The draw could not run', 'The automatic draw in “{group}” is impossible with the current exclusions. Remove some of them and run it again.'),
    ('draw_failed', 'kk', 'Жеребе тартылмады', '«{group}» тобында қазіргі шектеулермен автоматты жеребе мүмкін емес. Кейбір шектеулерді алып тастап, қайта іске қосыңыз.'),
    ('message_to_recipient', 'ru', 'Тайный Санта написал вам', 'Новое сообщение в группе «{group}».'),
    ('message_to_recipient', 'en', 'Your Secret Santa wrote to you', 'New message in “{group}”.'),
    ('message_to_recipient', 'kk', 'Құпия Санта сізге жазды', '«{group}» тобында жаңа хабарлама.'),
    ('message_to_santa', 'ru', 'Новое сообщение от получателя', 'Новое сообщение в группе «{group}».'),
    ('message_to_santa', 'en', 'New message from your giftee', 'New message in “{group}”.'),
    ('message_to_santa', 'kk', 'Сыйлық алушыдан жаңа хабарлама', '«{group}» тобында жаңа хабарлама.'),
    ('recipient_left', 'ru', 'Ваш получатель покинул группу', 'В группе «{group}» ваш получатель удалил аккаунт. Подарок ему больше не нужен.'),
    ('recipient_left', 'en', 'Your giftee left the group', 'Your giftee in “{group}” deleted their account. You no longer need a gift for them.'),
    ('recipient_left', 'kk', 'Сыйлық алушыңыз топтан шықты', '«{group}» тобында сыйлық алушыңыз аккаунтын жойды. Оған сыйлық енді қажет емес.'),
    ('new_recipient', 'ru', 'У вас новый получатель', 'В группе «{group}» участник вышел, и теперь вы дарите подарок другому человеку. Загляните в приложение.'),
    ('new_recipient', 'en', 'You have a new giftee', 'Someone left “{group}”, so you now give a gift to another person. Open the app to see who.'),
    ('new_recipient', 'kk', 'Сізде жаңа сыйлық алушы бар', '«{group}» тобынан біреу шықты, енді сіз басқа адамға сыйлық бересіз. Қосымшаны ашып қараңыз.'),
    ('exchange_soon_3d', 'ru', 'До вручения 3 дня', 'Обмен подарками в группе «{group}» через 3 дня.'),
    ('exchange_soon_3d', 'en', '3 days until the gift exchange', 'The gift exchange in “{group}” is in 3 days.'),
    ('exchange_soon_3d', 'kk', 'Сыйлық алмасуға 3 күн қалды', '«{group}» тобында сыйлық алмасуға 3 күн қалды.'),
    ('exchange_soon_1d', 'ru', 'Вручение завтра', 'Обмен подарками в группе «{group}» уже завтра. Не забудьте подарок!'),
    ('exchange_soon_1d', 'en', 'Gift exchange is tomorrow', 'The gift exchange in “{group}” is tomorrow. Don''t forget your gift!'),
    ('exchange_soon_1d', 'kk', 'Сыйлық алмасу ертең', '«{group}» тобында сыйлық алмасу ертең. Сыйлықты ұмытпаңыз!')
  ) t(kind, locale, title, body)
  where t.kind = p_kind and t.locale = case when p_locale in ('ru', 'en', 'kk') then p_locale else 'ru' end
$$;

-- Положить уведомление пользователю на его языке. Повтор с тем же ключом ничего не делает.
create function private.notify(p_user_id uuid, p_group_id uuid, p_kind text, p_dedupe_key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_locale text;
  v_group text;
  t record;
begin
  if p_user_id is null then return; end if;
  select p.locale into v_locale from public.profiles p where p.id = p_user_id;
  select g.name into v_group from public.groups g where g.id = p_group_id;
  select * into t from private.notification_text(p_kind, coalesce(v_locale, 'ru'));
  if t.title is null then raise exception 'unknown notification kind %', p_kind; end if;
  insert into public.notifications (user_id, group_id, kind, title, body, link, dedupe_key)
  values (p_user_id, p_group_id, p_kind, t.title, replace(t.body, '{group}', coalesce(v_group, '')),
    case when p_group_id is not null then '/groups/' || p_group_id end, p_dedupe_key)
  on conflict (dedupe_key) do nothing;
end $$;

-- ---------------------------------------------------------------- события

-- Жеребьёвка проведена (руками или автозапуском) и автожеребьёвка невозможна.
create function private.on_group_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'drawn' and old.status = 'open' then
    perform private.notify(m.user_id, new.id, 'draw_done', 'draw_done:' || new.id || ':' || m.user_id)
    from public.members m where m.group_id = new.id and m.status = 'active' and m.user_id is not null;
  end if;
  if new.draw_failed_at is not null and old.draw_failed_at is null then
    perform private.notify(new.owner_id, new.id, 'draw_failed',
      'draw_failed:' || new.id || ':' || extract(epoch from new.draw_failed_at)::bigint);
  end if;
  return null;
end $$;

create trigger groups_notify after update of status, draw_failed_at on public.groups
for each row execute function private.on_group_change();

-- Новое сообщение: второй стороне, не чаще раза в 15 минут, пока прошлое уведомление не прочитано.
create function private.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_chat public.chats;
  v_to uuid;
  v_kind text;
  v_side text;
begin
  select * into v_chat from public.chats where id = new.chat_id;
  if new.author_role = 'santa' then
    v_side := 'recipient';
    v_kind := 'message_to_recipient';
    select m.user_id into v_to from public.members m where m.id = v_chat.receiver_member_id;
  else
    v_side := 'santa';
    v_kind := 'message_to_santa';
    select m.user_id into v_to from public.assignments a join public.members m on m.id = a.giver_member_id
    where a.chat_id = new.chat_id and a.status = 'active';
  end if;
  if v_to is null or exists (
    select 1 from public.notifications n
    where n.user_id = v_to and n.read_at is null and n.created_at > now() - interval '15 minutes'
      and n.dedupe_key like 'msg:' || new.chat_id || ':' || v_side || ':%'
  ) then
    return null;
  end if;
  perform private.notify(v_to, v_chat.group_id, v_kind, 'msg:' || new.chat_id || ':' || v_side || ':' || new.id);
  return null;
end $$;

create trigger messages_notify after insert on public.messages
for each row execute function private.on_message();

-- Выход участника после жеребьёвки: его даритель узнаёт, что получателя нет или что получатель новый (Q1).
create or replace function private.leave_after_draw(p_member_id uuid, p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a_in record;
  a_out record;
  v_chat uuid;
  v_giver_user uuid;
begin
  select * into a_in from public.assignments where receiver_member_id = p_member_id and status = 'active';
  select * into a_out from public.assignments where giver_member_id = p_member_id and status = 'active';
  select m.user_id into v_giver_user from public.members m where m.id = a_in.giver_member_id;

  if a_in.id is not null then
    delete from public.chats where id = a_in.chat_id; -- каскадом уходят пара, сообщения и отметки прочтения
  end if;

  if a_out.id is not null and a_in.id is not null and a_in.giver_member_id <> a_out.receiver_member_id and not exists (
    select 1 from public.exclusion_set_members x join public.exclusion_set_members y on y.set_id = x.set_id
    where x.member_id = a_in.giver_member_id and y.member_id = a_out.receiver_member_id
  ) then
    delete from public.chats where id = a_out.chat_id;
    insert into public.chats (group_id, receiver_member_id) values (p_group_id, a_out.receiver_member_id) returning id into v_chat;
    insert into public.assignments (group_id, giver_member_id, receiver_member_id, chat_id)
    values (p_group_id, a_in.giver_member_id, a_out.receiver_member_id, v_chat);
    perform private.notify(v_giver_user, p_group_id, 'new_recipient', 'new_recipient:' || v_chat);
  else
    if a_out.id is not null then
      update public.assignments set status = 'closed' where id = a_out.id;
      delete from public.messages where chat_id = a_out.chat_id;
      delete from public.chat_reads where chat_id = a_out.chat_id;
    end if;
    if a_in.id is not null then
      perform private.notify(v_giver_user, p_group_id, 'recipient_left', 'recipient_left:' || a_in.chat_id);
    end if;
  end if;

  delete from public.wishlists where member_id = p_member_id;
  delete from public.wishlist_items where member_id = p_member_id;
  update public.members set status = 'left', left_at = now(), user_id = null where id = p_member_id;
end $$;

-- Напоминания за 3 и 1 день до вручения, не раньше 08:00 по Алматы. Повтор в тот же день отсекает ключ.
create function private.send_reminders(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamp := p_now at time zone 'Asia/Almaty';
  v_count int := 0;
  g record;
begin
  if extract(hour from v_now) < 8 then return 0; end if;
  for g in
    select x.id, ((x.exchange_at at time zone 'Asia/Almaty')::date - v_now::date) as days_left
    from public.groups x
    where x.status = 'drawn' and x.exchange_at > p_now
      and ((x.exchange_at at time zone 'Asia/Almaty')::date - v_now::date) in (1, 3)
  loop
    perform private.notify(m.user_id, g.id, 'exchange_soon_' || g.days_left || 'd',
      'remind:' || g.id || ':' || g.days_left || ':' || m.user_id)
    from public.members m where m.group_id = g.id and m.status = 'active' and m.user_id is not null;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- лента в приложении

-- Прочитать: все свои или переданные id. Ленту клиент читает напрямую: select из notifications (RLS: только свои).
create function public.mark_notifications_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  perform private.require_auth();
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------- письма через Brevo

create function private.html_escape(p text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

-- Раз в минуту: до 50 неотправленных писем за последние сутки. Демо-адреса не шлём (домен .test не существует).
-- shortcut: pg_net шлёт без ожидания ответа, письмо считается отправленным после постановки запроса;
--   если Brevo ответил ошибкой, повтора нет. Смотреть net._http_response, если письма начнут теряться.
create function private.send_pending_emails() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_from text;
  v_site text;
  v_count int := 0;
  n record;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'brevo_api_key';
  select decrypted_secret into v_from from vault.decrypted_secrets where name = 'brevo_sender_email';
  select coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'site_url'), 'https://secret-santa-tau-liard.vercel.app')
  into v_site;
  if v_key is null or v_from is null then return 0; end if;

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
      url := 'https://api.brevo.com/v3/smtp/email',
      headers := jsonb_build_object('api-key', v_key, 'content-type', 'application/json', 'accept', 'application/json'),
      body := jsonb_build_object(
        'sender', jsonb_build_object('name', case n.locale when 'en' then 'Secret Santa' when 'kk' then 'Құпия Санта' else 'Тайный Санта' end, 'email', v_from),
        'to', jsonb_build_array(jsonb_build_object('email', n.email)),
        'subject', n.title,
        'htmlContent',
          '<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a">'
          || '<h2 style="margin:0 0 12px">' || private.html_escape(n.title) || '</h2>'
          || '<p style="margin:0 0 20px">' || private.html_escape(n.body) || '</p>'
          || case when n.link is not null then
               '<p><a href="' || private.html_escape(v_site || n.link) || '" style="background:#b3261e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">'
               || case n.locale when 'en' then 'Open' when 'kk' then 'Ашу' else 'Открыть' end || '</a></p>'
             else '' end
          || '</div>'
      )
    );
    update public.notifications set email_sent_at = now(), email_attempts = email_attempts + 1 where id = n.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ---------------------------------------------------------------- права и расписание

revoke execute on function private.notification_text(text, text), private.notify(uuid, uuid, text, text),
  private.on_group_change(), private.on_message(), private.send_reminders(timestamptz), private.html_escape(text),
  private.send_pending_emails() from public, anon, authenticated;
revoke execute on function private.leave_after_draw(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('send-emails', '* * * * *', 'select private.send_pending_emails()');
    perform cron.schedule('reminders', '0 * * * *', 'select private.send_reminders()');
  end if;
end $$;
