-- Режим «Двойная тайна» (groups.hide_recipient): даритель до дня вручения не знает, кому дарит.
-- Он видит вишлист получателя, «что не дарить», размеры и анонимный чат, но ни имени, ни аватара,
-- ни member_id / user_id, которые можно сопоставить со списком участников.
--
-- Связь «даритель → получатель» в базе лежит в assignments.receiver_member_id, chats.receiver_member_id,
-- wishlists/wishlist_items.member_id, путях картинок вишлиста ({uid}/...) и фото благодарности ({uid}/...).
-- В скрытом режиме до exchange_at даритель не читает ни одну из этих строк напрямую (RLS), а вишлист
-- получает через get_recipient_wishlist, где нет ни одного id человека. В классическом режиме всё как раньше.
-- Режим меняется только до жеребьёвки (RPC и триггер). После exchange_at скрытый режим ведёт себя как классический.

alter table public.groups add column hide_recipient boolean not null default false;

-- ---------------------------------------------------------------- помощники

-- Получатель сейчас скрыт от своего дарителя в этой группе?
create function private.recipient_hidden(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select g.hide_recipient and now() < g.exchange_at from public.groups g where g.id = p_group_id), false)
$$;

-- После жеребьёвки режим не меняется никаким путём записи.
create function private.lock_hide_recipient() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.hide_recipient is distinct from old.hide_recipient and old.status <> 'open' then
    perform private.err('GROUP_LOCKED', 'hide_recipient');
  end if;
  return new;
end $$;

create trigger groups_lock_hide_recipient before update of hide_recipient on public.groups
for each row execute function private.lock_hide_recipient();

-- Даритель читает вишлист получателя напрямую только в классическом режиме (или после дня вручения).
create or replace function private.is_giver_of(p_member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assignments a
    join public.members g on g.id = a.giver_member_id
    where a.receiver_member_id = p_member_id and a.status = 'active'
      and g.user_id = auth.uid() and g.status = 'active'
      and not private.recipient_hidden(a.group_id))
$$;

-- Благодарность: получатель (автор) видит всегда, Санта — если получатель для него не скрыт
-- (в photo_path лежит uid получателя).
create function private.thanks_visible(p_chat_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case private.chat_role(p_chat_id)
    when 'recipient' then true
    when 'santa' then not private.recipient_hidden((select c.group_id from public.chats c where c.id = p_chat_id))
    else false
  end
$$;

create or replace function private.thanks_object_readable(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.thanks_visible(private.thanks_chat_from_path(p_name)), false)
    and exists (
      select 1 from public.chats c join public.members m on m.id = c.receiver_member_id
      where c.id = private.thanks_chat_from_path(p_name) and m.user_id::text = split_part(p_name, '/', 1)
    )
$$;

-- ---------------------------------------------------------------- RLS

-- Свою пару даритель читает напрямую только когда получатель не скрыт; раскрытые пары — как раньше.
drop policy assignments_read on public.assignments;
create policy assignments_read on public.assignments for select to authenticated
  using (
    (private.owns_member(giver_member_id) and not private.recipient_hidden(group_id))
    or (revealed_at is not null and private.is_member(group_id))
  );

-- В строке чата есть receiver_member_id: дарителю в скрытом режиме она не видна.
drop policy chats_read on public.chats;
create policy chats_read on public.chats for select to authenticated
  using (
    private.owns_member(receiver_member_id)
    or (
      not private.recipient_hidden(group_id)
      and exists (select 1 from public.assignments a where a.chat_id = chats.id and a.status = 'active' and private.owns_member(a.giver_member_id))
    )
  );

drop policy thanks_read on public.thanks;
create policy thanks_read on public.thanks for select to authenticated
  using (private.thanks_visible(chat_id));

-- ---------------------------------------------------------------- RPC

drop function public.create_group(text, numeric, text, timestamptz, timestamptz);
create function public.create_group(
  p_name text, p_budget_amount numeric, p_budget_currency text, p_draw_at timestamptz, p_exchange_at timestamptz,
  p_hide_recipient boolean default false
) returns public.groups
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_group public.groups;
  v_member uuid;
begin
  perform private.validate_group_fields(p_name, p_budget_amount, p_budget_currency, p_draw_at, p_exchange_at, true);
  insert into public.groups (name, budget_amount, budget_currency, draw_at, exchange_at, invite_code, owner_id, hide_recipient)
  values (btrim(p_name), p_budget_amount, p_budget_currency, p_draw_at, p_exchange_at, private.new_invite_code(), v_uid,
    coalesce(p_hide_recipient, false))
  returning * into v_group;
  insert into public.members (group_id, user_id, role) values (v_group.id, v_uid, 'organizer') returning id into v_member;
  insert into public.wishlists (member_id) values (v_member);
  return v_group;
end $$;

drop function public.update_group(uuid, text, numeric, text, timestamptz, timestamptz);
create function public.update_group(
  p_group_id uuid, p_name text default null, p_budget_amount numeric default null, p_budget_currency text default null,
  p_draw_at timestamptz default null, p_exchange_at timestamptz default null, p_hide_recipient boolean default null
) returns public.groups
language plpgsql security definer set search_path = '' as $$
declare
  v_g public.groups;
  v_draw_changed boolean;
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  select * into v_g from public.groups where id = p_group_id for update;
  v_draw_changed := p_draw_at is not null and p_draw_at is distinct from v_g.draw_at;
  if v_draw_changed and v_g.status <> 'open' then perform private.err('GROUP_LOCKED', 'draw_at'); end if;
  if p_hide_recipient is not null and p_hide_recipient is distinct from v_g.hide_recipient and v_g.status <> 'open' then
    perform private.err('GROUP_LOCKED', 'hide_recipient');
  end if;
  perform private.validate_group_fields(
    coalesce(p_name, v_g.name), coalesce(p_budget_amount, v_g.budget_amount), coalesce(p_budget_currency, v_g.budget_currency),
    coalesce(p_draw_at, v_g.draw_at), coalesce(p_exchange_at, v_g.exchange_at), v_draw_changed);
  update public.groups set
    name = btrim(coalesce(p_name, name)),
    budget_amount = coalesce(p_budget_amount, budget_amount),
    budget_currency = coalesce(p_budget_currency, budget_currency),
    draw_at = coalesce(p_draw_at, draw_at),
    exchange_at = coalesce(p_exchange_at, exchange_at),
    hide_recipient = coalesce(p_hide_recipient, hide_recipient),
    draw_failed_at = case when v_draw_changed then null else draw_failed_at end
  where id = p_group_id
  returning * into v_g;
  return v_g;
end $$;

-- Моя пара: в скрытом режиме без id, имени и аватара получателя.
drop function public.get_my_assignment(uuid);
create function public.get_my_assignment(p_group_id uuid)
returns table (
  assignment_id uuid, status text, receiver_member_id uuid, receiver_display_name text, receiver_avatar_url text,
  chat_id uuid, bought boolean, received boolean, revealed boolean, recipient_hidden boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid;
  v_hidden boolean;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  v_hidden := private.recipient_hidden(p_group_id);
  return query
  select a.id, a.status,
    case when v_hidden then null else a.receiver_member_id end,
    case when v_hidden then null else p.display_name end,
    case when v_hidden then null else p.avatar_url end,
    a.chat_id, a.bought_at is not null, a.received_at is not null, a.revealed_at is not null, v_hidden
  from public.assignments a
  join public.members r on r.id = a.receiver_member_id
  left join public.profiles p on p.id = r.user_id
  where a.giver_member_id = v_me and a.status = 'active';
end $$;

-- Вишлист моего получателя без единого id человека. В скрытом режиме без картинок: их путь содержит uid владельца.
create function public.get_recipient_wishlist(p_group_id uuid)
returns table (do_not_gift text, sizes text, items jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid;
  v_receiver uuid;
  v_hidden boolean;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  select a.receiver_member_id into v_receiver from public.assignments a
  where a.giver_member_id = v_me and a.status = 'active';
  if v_receiver is null then perform private.err('NO_ASSIGNMENT'); end if;
  v_hidden := private.recipient_hidden(p_group_id);
  return query
  select coalesce(w.do_not_gift, ''), coalesce(w.sizes, ''),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'title', i.title, 'comment', i.comment, 'url', i.url, 'price_text', i.price_text,
        'image_url', case when v_hidden then null else i.image_url end,
        'price', i.price, 'currency', i.currency, 'brand', i.brand, 'specs', i.specs
      ) order by i.position, i.created_at)
      from public.wishlist_items i where i.member_id = v_receiver
    ), '[]'::jsonb)
  from (select 1) one
  left join public.wishlists w on w.member_id = v_receiver;
end $$;

-- ---------------------------------------------------------------- права

revoke execute on function private.recipient_hidden(uuid), private.thanks_visible(uuid), private.lock_hide_recipient()
  from public, anon;
grant execute on function private.recipient_hidden(uuid), private.thanks_visible(uuid) to authenticated; -- нужны политикам
revoke execute on function public.create_group(text, numeric, text, timestamptz, timestamptz, boolean),
  public.update_group(uuid, text, numeric, text, timestamptz, timestamptz, boolean),
  public.get_my_assignment(uuid), public.get_recipient_wishlist(uuid) from public, anon;
grant execute on function public.create_group(text, numeric, text, timestamptz, timestamptz, boolean),
  public.update_group(uuid, text, numeric, text, timestamptz, timestamptz, boolean),
  public.get_my_assignment(uuid), public.get_recipient_wishlist(uuid) to authenticated;
