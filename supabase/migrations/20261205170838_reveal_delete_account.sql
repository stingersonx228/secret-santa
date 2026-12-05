-- Раскрытие (контракт §3.8, SPEC 3.10) и удаление аккаунта (§3.9, SPEC 3.9, решение Q1).
-- Удаление сделано SQL-функцией, а не Edge Function: владелец функции (postgres) сам удаляет строку
-- auth.users, поэтому service_role не нужен нигде.

create function public.reveal_my_pair(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  perform private.require_auth();
  select x.id, x.revealed_at, g.exchange_at into a
  from public.assignments x join public.groups g on g.id = x.group_id
  where x.group_id = p_group_id and x.status = 'active' and x.giver_member_id = private.my_member_id(p_group_id)
  for update of x;
  if not found then perform private.err('NO_ASSIGNMENT'); end if;
  if now() < a.exchange_at then perform private.err('REVEAL_NOT_YET'); end if;
  if a.revealed_at is not null then perform private.err('ALREADY_REVEALED'); end if;
  update public.assignments set revealed_at = now() where id = a.id;
end $$;

create function public.get_reveals(p_group_id uuid)
returns table (
  giver_member_id uuid, giver_display_name text, giver_avatar_url text,
  receiver_member_id uuid, receiver_display_name text, receiver_avatar_url text, revealed_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if not private.is_member(p_group_id) then perform private.err('NOT_MEMBER'); end if;
  return query
  select a.giver_member_id, gp.display_name, gp.avatar_url, a.receiver_member_id, rp.display_name, rp.avatar_url, a.revealed_at
  from public.assignments a
  join public.members gm on gm.id = a.giver_member_id
  join public.members rm on rm.id = a.receiver_member_id
  left join public.profiles gp on gp.id = gm.user_id
  left join public.profiles rp on rp.id = rm.user_id
  where a.group_id = p_group_id and a.revealed_at is not null
  order by a.revealed_at;
end $$;

-- Участник уходит из группы, где жеребьёвка уже прошла.
--   G -> L (L получатель): пара и её чат удаляются.
--   L -> X (L даритель):   если G есть, G <> X и G, X не в одном наборе исключений, G начинает дарить X (новый чат);
--                          иначе пара закрывается, сообщения удаляются, X видит santa_left.
create function private.leave_after_draw(p_member_id uuid, p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a_in record;
  a_out record;
  v_chat uuid;
begin
  select * into a_in from public.assignments where receiver_member_id = p_member_id and status = 'active';
  select * into a_out from public.assignments where giver_member_id = p_member_id and status = 'active';

  if a_in.id is not null then
    delete from public.chats where id = a_in.chat_id; -- каскадом уходят пара, сообщения и отметки прочтения
  end if;

  if a_out.id is not null then
    if a_in.id is not null and a_in.giver_member_id <> a_out.receiver_member_id and not exists (
      select 1 from public.exclusion_set_members x join public.exclusion_set_members y on y.set_id = x.set_id
      where x.member_id = a_in.giver_member_id and y.member_id = a_out.receiver_member_id
    ) then
      delete from public.chats where id = a_out.chat_id;
      insert into public.chats (group_id, receiver_member_id) values (p_group_id, a_out.receiver_member_id) returning id into v_chat;
      insert into public.assignments (group_id, giver_member_id, receiver_member_id, chat_id)
      values (p_group_id, a_in.giver_member_id, a_out.receiver_member_id, v_chat);
    else
      update public.assignments set status = 'closed' where id = a_out.id;
      delete from public.messages where chat_id = a_out.chat_id;
      delete from public.chat_reads where chat_id = a_out.chat_id;
    end if;
  end if;

  delete from public.wishlists where member_id = p_member_id;
  delete from public.wishlist_items where member_id = p_member_id;
  update public.members set status = 'left', left_at = now(), user_id = null where id = p_member_id;
end $$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_owned uuid[];
  m record;
begin
  select array_agg(o.group_id order by o.group_id) into v_owned
  from public.members o where o.user_id = v_uid and o.status = 'active' and o.role = 'organizer';
  if v_owned is not null then perform private.err('OWNER_MUST_TRANSFER', to_jsonb(v_owned)::text); end if;

  for m in
    select mm.id, mm.group_id, g.status from public.members mm join public.groups g on g.id = mm.group_id
    where mm.user_id = v_uid and mm.status = 'active'
    for update of g
  loop
    if m.status = 'open' then
      perform private.drop_member_before_draw(m.id, m.group_id);
    else
      perform private.leave_after_draw(m.id, m.group_id);
    end if;
  end loop;

  -- Профиль и сессии уходят каскадом от auth.users.
  delete from auth.users where id = v_uid;
end $$;

revoke execute on function private.leave_after_draw(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.reveal_my_pair(uuid), public.get_reveals(uuid), public.delete_my_account() from public, anon;
grant execute on function public.reveal_my_pair(uuid), public.get_reveals(uuid), public.delete_my_account() to authenticated;
