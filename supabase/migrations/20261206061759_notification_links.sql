-- Уведомления ведут прямо туда, где событие (нашёл QA 06.12): сообщение — в чат, жеребьёвка и благодарность —
-- на «Кому я дарю». chat_id в ссылке получателя ничего не выдаёт: свой чат он и так знает.

create function private.notify(p_user_id uuid, p_group_id uuid, p_kind text, p_dedupe_key text, p_link text)
returns void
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
    coalesce(p_link, case when p_group_id is not null then '/groups/' || p_group_id end), p_dedupe_key)
  on conflict (dedupe_key) do nothing;
end $$;

-- Прежняя подпись без ссылки ведёт на страницу группы, как раньше.
create or replace function private.notify(p_user_id uuid, p_group_id uuid, p_kind text, p_dedupe_key text) returns void
language sql security definer set search_path = '' as $$
  select private.notify(p_user_id, p_group_id, p_kind, p_dedupe_key, null::text)
$$;

revoke execute on function private.notify(uuid, uuid, text, text, text) from public, anon, authenticated;

create or replace function private.on_message() returns trigger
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
  perform private.notify(v_to, v_chat.group_id, v_kind, 'msg:' || new.chat_id || ':' || v_side || ':' || new.id,
    '/groups/' || v_chat.group_id || '/chat/' || new.chat_id);
  return null;
end $$;

create or replace function private.on_group_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'drawn' and old.status = 'open' then
    perform private.notify(m.user_id, new.id, 'draw_done', 'draw_done:' || new.id || ':' || m.user_id, '/groups/' || new.id || '/gift')
    from public.members m where m.group_id = new.id and m.status = 'active' and m.user_id is not null;
  end if;
  if new.draw_failed_at is not null and old.draw_failed_at is null then
    perform private.notify(new.owner_id, new.id, 'draw_failed',
      'draw_failed:' || new.id || ':' || extract(epoch from new.draw_failed_at)::bigint);
  end if;
  return null;
end $$;

create or replace function public.send_thanks(p_chat_id uuid, p_body text, p_photo_path text default null)
returns public.thanks
language plpgsql security definer set search_path = '' as $$
declare
  v_chat public.chats;
  v_santa uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_row public.thanks;
begin
  if auth.uid() is null then perform private.err('NOT_AUTHENTICATED'); end if;
  if private.chat_role(p_chat_id) is distinct from 'recipient' then perform private.err('NOT_FOUND'); end if;
  if char_length(v_body) not between 1 and 500 then perform private.err('VALIDATION_FAILED', 'body'); end if;
  if p_photo_path is not null and p_photo_path <> auth.uid()::text || '/' || p_chat_id::text || '.jpg' then
    perform private.err('VALIDATION_FAILED', 'photo_path');
  end if;

  select * into v_chat from public.chats where id = p_chat_id;
  select m.user_id into v_santa from public.assignments a join public.members m on m.id = a.giver_member_id
  where a.chat_id = p_chat_id and a.status = 'active';
  if v_santa is null then perform private.err('NO_ASSIGNMENT'); end if;

  insert into public.thanks (chat_id, body, photo_path) values (p_chat_id, v_body, p_photo_path)
  on conflict (chat_id) do update set body = excluded.body, photo_path = excluded.photo_path
  returning * into v_row;

  -- Санте одно уведомление на чат: правки текста не шлют новых писем.
  perform private.notify(v_santa, v_chat.group_id, 'thanks_received', 'thanks:' || p_chat_id,
    '/groups/' || v_chat.group_id || '/gift');
  return v_row;
end $$;

-- Уже выданные уведомления тоже ведут в нужное место.
update public.notifications set link = '/groups/' || group_id || '/chat/' || split_part(dedupe_key, ':', 2)
where kind in ('message_to_recipient', 'message_to_santa') and group_id is not null and dedupe_key like 'msg:%';
update public.notifications set link = '/groups/' || group_id || '/gift'
where kind in ('draw_done', 'thanks_received') and group_id is not null;
