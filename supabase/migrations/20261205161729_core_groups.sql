-- Ядро: профили, группы, участники, вишлисты, исключения, пары и чаты (без сообщений).
-- Контракт: docs/CONTRACT.md, разделы 0, 1.1–1.7, 2, 3.1–3.3.
-- Все клиентские записи, кроме своего профиля и своего вишлиста, идут через RPC.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------- таблицы

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(btrim(display_name)) <= 50),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2000),
  locale text not null default 'ru' check (locale in ('ru', 'kk', 'en')),
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  budget_amount numeric(12, 2) not null check (budget_amount > 0),
  budget_currency text not null check (budget_currency in ('KZT', 'RUB', 'USD', 'EUR')),
  draw_at timestamptz not null,
  exchange_at timestamptz not null,
  invite_code text not null unique check (invite_code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$'),
  status text not null default 'open' check (status in ('open', 'drawn')),
  drawn_at timestamptz,
  draw_failed_at timestamptz,
  owner_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (exchange_at > draw_at)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  role text not null default 'participant' check (role in ('organizer', 'participant')),
  status text not null default 'active' check (status in ('active', 'left')),
  joined_at timestamptz not null default now(),
  left_at timestamptz
);
create unique index members_group_user_uq on public.members (group_id, user_id) where user_id is not null;
create index members_user_idx on public.members (user_id);

create table public.wishlists (
  member_id uuid primary key references public.members (id) on delete cascade,
  do_not_gift text not null default '' check (char_length(do_not_gift) <= 1000),
  sizes text not null default '' check (char_length(sizes) <= 500),
  updated_at timestamptz not null default now()
);

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  comment text check (comment is null or char_length(comment) <= 500),
  url text check (url is null or (char_length(url) <= 2000 and url ~* '^https?://')),
  image_url text check (image_url is null or (char_length(image_url) <= 2000 and image_url ~* '^https?://')),
  price_text text check (price_text is null or char_length(price_text) <= 40),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index wishlist_items_member_idx on public.wishlist_items (member_id, position);

create table public.exclusion_sets (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.exclusion_set_members (
  set_id uuid not null references public.exclusion_sets (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  primary key (set_id, member_id)
);

create table public.chats (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  receiver_member_id uuid not null references public.members (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  giver_member_id uuid not null references public.members (id) on delete cascade,
  receiver_member_id uuid not null references public.members (id) on delete cascade,
  chat_id uuid not null references public.chats (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'closed')),
  bought_at timestamptz,
  received_at timestamptz,
  revealed_at timestamptz,
  created_at timestamptz not null default now(),
  check (giver_member_id <> receiver_member_id)
);
create unique index assignments_active_giver_uq on public.assignments (giver_member_id) where status = 'active';
create unique index assignments_active_receiver_uq on public.assignments (receiver_member_id) where status = 'active';
create index assignments_group_idx on public.assignments (group_id);

-- ---------------------------------------------------------------- помощники (не видны в API)

create function private.err(p_code text, p_detail text default null, p_hint text default null)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = coalesce(p_detail, ''), hint = coalesce(p_hint, '');
end $$;

create function private.require_auth() returns uuid
language plpgsql stable set search_path = '' as $$
declare v uuid := auth.uid();
begin
  if v is null then perform private.err('NOT_AUTHENTICATED'); end if;
  return v;
end $$;

-- member_id текущего пользователя в группе (только активное участие).
create function private.my_member_id(p_group_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m
  where m.group_id = p_group_id and m.user_id = auth.uid() and m.status = 'active'
$$;

create function private.is_member(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
    where m.group_id = p_group_id and m.user_id = auth.uid() and m.status = 'active')
$$;

create function private.is_organizer(p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
    where m.group_id = p_group_id and m.user_id = auth.uid() and m.status = 'active' and m.role = 'organizer')
$$;

-- Это мой member_id (в любой группе, активное участие)?
create function private.owns_member(p_member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m
    where m.id = p_member_id and m.user_id = auth.uid() and m.status = 'active')
$$;

-- Я текущий даритель этого участника?
create function private.is_giver_of(p_member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assignments a
    join public.members g on g.id = a.giver_member_id
    where a.receiver_member_id = p_member_id and a.status = 'active'
      and g.user_id = auth.uid() and g.status = 'active')
$$;

-- Есть ли у пользователя общая группа со мной?
create function private.shares_group(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members a
    join public.members b on b.group_id = a.group_id
    where a.user_id = auth.uid() and a.status = 'active'
      and b.user_id = p_user_id and b.status = 'active')
$$;

create function private.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  bytes bytea;
  code text;
begin
  loop
    bytes := extensions.gen_random_bytes(8);
    code := '';
    for i in 0..7 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.groups g where g.invite_code = code);
  end loop;
  return code;
end $$;

-- Убрать участника до жеребьёвки: его исключения снимаются, наборы меньше двух удаляются.
create function private.drop_member_before_draw(p_member_id uuid, p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.members m where m.id = p_member_id;
  delete from public.exclusion_sets s
  where s.group_id = p_group_id
    and (select count(*) from public.exclusion_set_members x where x.set_id = s.id) < 2;
  update public.groups g set draw_failed_at = null where g.id = p_group_id;
end $$;

create function private.validate_group_fields(
  p_name text, p_budget_amount numeric, p_budget_currency text, p_draw_at timestamptz, p_exchange_at timestamptz,
  p_check_draw_future boolean
) returns void language plpgsql set search_path = '' as $$
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then perform private.err('VALIDATION_FAILED', 'name'); end if;
  if p_budget_amount is null or p_budget_amount <= 0 or p_budget_amount > 9999999999 then perform private.err('VALIDATION_FAILED', 'budget_amount'); end if;
  if p_budget_currency is null or p_budget_currency not in ('KZT', 'RUB', 'USD', 'EUR') then perform private.err('VALIDATION_FAILED', 'budget_currency'); end if;
  if p_draw_at is null or (p_check_draw_future and p_draw_at <= now()) then perform private.err('VALIDATION_FAILED', 'draw_at'); end if;
  if p_exchange_at is null or p_exchange_at <= p_draw_at then perform private.err('VALIDATION_FAILED', 'exchange_at'); end if;
end $$;

-- ---------------------------------------------------------------- профиль создаётся при регистрации

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (id, display_name, locale)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 50),
    case when v_locale in ('ru', 'kk', 'en') then v_locale else 'ru' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- RLS и права таблиц

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.wishlists enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.exclusion_sets enable row level security;
alter table public.exclusion_set_members enable row level security;
alter table public.chats enable row level security;
alter table public.assignments enable row level security;

revoke all on public.profiles, public.groups, public.members, public.wishlists, public.wishlist_items,
  public.exclusion_sets, public.exclusion_set_members, public.chats, public.assignments from anon, authenticated;

grant select on public.profiles, public.groups, public.members, public.wishlists, public.wishlist_items,
  public.chats, public.assignments to authenticated;
grant update (display_name, avatar_url, locale) on public.profiles to authenticated;
grant insert, update, delete on public.wishlist_items to authenticated;
grant insert, update on public.wishlists to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.shares_group(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy groups_read on public.groups for select to authenticated
  using (private.is_member(id));

create policy members_read on public.members for select to authenticated
  using (private.is_member(group_id));

create policy wishlists_read on public.wishlists for select to authenticated
  using (private.owns_member(member_id) or private.is_giver_of(member_id));
create policy wishlists_insert on public.wishlists for insert to authenticated
  with check (private.owns_member(member_id));
create policy wishlists_update on public.wishlists for update to authenticated
  using (private.owns_member(member_id)) with check (private.owns_member(member_id));

create policy items_read on public.wishlist_items for select to authenticated
  using (private.owns_member(member_id) or private.is_giver_of(member_id));
create policy items_insert on public.wishlist_items for insert to authenticated
  with check (private.owns_member(member_id));
create policy items_update on public.wishlist_items for update to authenticated
  using (private.owns_member(member_id)) with check (private.owns_member(member_id));
create policy items_delete on public.wishlist_items for delete to authenticated
  using (private.owns_member(member_id));

-- Пару видит только её даритель; раскрытую пару видят все участники группы.
create policy assignments_read on public.assignments for select to authenticated
  using (private.owns_member(giver_member_id) or (revealed_at is not null and private.is_member(group_id)));

-- Чат видят получатель (по receiver_member_id) и даритель (через свою пару).
create policy chats_read on public.chats for select to authenticated
  using (
    private.owns_member(receiver_member_id)
    or exists (select 1 from public.assignments a where a.chat_id = chats.id and a.status = 'active' and private.owns_member(a.giver_member_id))
  );

-- exclusion_*: политик нет, клиентских прав нет, только RPC организатора.

-- updated_at
create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger wishlists_touch before update on public.wishlists for each row execute function private.touch_updated_at();
create trigger wishlist_items_touch before update on public.wishlist_items for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- RPC 3.1 Группы и участники

create function public.create_group(
  p_name text, p_budget_amount numeric, p_budget_currency text, p_draw_at timestamptz, p_exchange_at timestamptz
) returns public.groups
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_group public.groups;
  v_member uuid;
begin
  perform private.validate_group_fields(p_name, p_budget_amount, p_budget_currency, p_draw_at, p_exchange_at, true);
  insert into public.groups (name, budget_amount, budget_currency, draw_at, exchange_at, invite_code, owner_id)
  values (btrim(p_name), p_budget_amount, p_budget_currency, p_draw_at, p_exchange_at, private.new_invite_code(), v_uid)
  returning * into v_group;
  insert into public.members (group_id, user_id, role) values (v_group.id, v_uid, 'organizer') returning id into v_member;
  insert into public.wishlists (member_id) values (v_member);
  return v_group;
end $$;

create function public.update_group(
  p_group_id uuid, p_name text default null, p_budget_amount numeric default null, p_budget_currency text default null,
  p_draw_at timestamptz default null, p_exchange_at timestamptz default null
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
  perform private.validate_group_fields(
    coalesce(p_name, v_g.name), coalesce(p_budget_amount, v_g.budget_amount), coalesce(p_budget_currency, v_g.budget_currency),
    coalesce(p_draw_at, v_g.draw_at), coalesce(p_exchange_at, v_g.exchange_at), v_draw_changed);
  update public.groups set
    name = btrim(coalesce(p_name, name)),
    budget_amount = coalesce(p_budget_amount, budget_amount),
    budget_currency = coalesce(p_budget_currency, budget_currency),
    draw_at = coalesce(p_draw_at, draw_at),
    exchange_at = coalesce(p_exchange_at, exchange_at),
    draw_failed_at = case when v_draw_changed then null else draw_failed_at end
  where id = p_group_id
  returning * into v_g;
  return v_g;
end $$;

create function public.delete_group(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  delete from public.groups where id = p_group_id;
end $$;

create function public.get_invite_preview(p_code text)
returns table (group_id uuid, name text, member_count int, status text, already_member boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_g public.groups;
begin
  perform private.require_auth();
  select * into v_g from public.groups g where g.invite_code = upper(btrim(coalesce(p_code, '')));
  if not found then perform private.err('INVITE_INVALID'); end if;
  return query select v_g.id, v_g.name,
    (select count(*)::int from public.members m where m.group_id = v_g.id and m.status = 'active'),
    v_g.status, private.is_member(v_g.id);
end $$;

create function public.join_group(p_code text)
returns table (group_id uuid, already_member boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_g public.groups;
  v_member uuid;
begin
  select * into v_g from public.groups g where g.invite_code = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then perform private.err('INVITE_INVALID'); end if;
  if private.is_member(v_g.id) then return query select v_g.id, true; return; end if;
  if v_g.status <> 'open' then perform private.err('JOIN_CLOSED'); end if;
  insert into public.members (group_id, user_id) values (v_g.id, v_uid) returning id into v_member;
  insert into public.wishlists (member_id) values (v_member);
  update public.groups set draw_failed_at = null where id = v_g.id;
  return query select v_g.id, false;
end $$;

create function public.leave_group(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_m public.members;
begin
  perform private.require_auth();
  select * into v_m from public.members m where m.group_id = p_group_id and m.user_id = auth.uid() and m.status = 'active';
  if not found then perform private.err('NOT_MEMBER'); end if;
  if v_m.role = 'organizer' then perform private.err('OWNER_MUST_TRANSFER', to_jsonb(array[p_group_id])::text); end if;
  if (select g.status from public.groups g where g.id = p_group_id) <> 'open' then perform private.err('GROUP_LOCKED'); end if;
  perform private.drop_member_before_draw(v_m.id, p_group_id);
end $$;

create function public.remove_member(p_group_id uuid, p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_target public.members;
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  if (select g.status from public.groups g where g.id = p_group_id) <> 'open' then perform private.err('GROUP_LOCKED'); end if;
  select * into v_target from public.members m where m.id = p_member_id and m.group_id = p_group_id and m.status = 'active';
  if not found then perform private.err('NOT_FOUND'); end if;
  if v_target.user_id = auth.uid() then perform private.err('CANNOT_REMOVE_SELF'); end if;
  perform private.drop_member_before_draw(v_target.id, p_group_id);
end $$;

create function public.transfer_ownership(p_group_id uuid, p_member_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_target public.members;
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  select * into v_target from public.members m
  where m.id = p_member_id and m.group_id = p_group_id and m.status = 'active' and m.user_id is not null;
  if not found then perform private.err('NOT_FOUND'); end if;
  if v_target.user_id = auth.uid() then return; end if;
  update public.members set role = 'participant' where group_id = p_group_id and role = 'organizer';
  update public.members set role = 'organizer' where id = v_target.id;
  update public.groups set owner_id = v_target.user_id where id = p_group_id;
end $$;

create function public.get_my_groups()
returns table (
  group_id uuid, name text, status text, my_role text, member_count int,
  draw_at timestamptz, exchange_at timestamptz, budget_amount numeric, budget_currency text, has_assignment boolean
)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.status, m.role,
    (select count(*)::int from public.members x where x.group_id = g.id and x.status = 'active'),
    g.draw_at, g.exchange_at, g.budget_amount, g.budget_currency,
    exists (select 1 from public.assignments a where a.giver_member_id = m.id and a.status = 'active')
  from public.members m
  join public.groups g on g.id = m.group_id
  where m.user_id = auth.uid() and m.status = 'active'
  order by g.exchange_at, g.created_at
$$;

create function public.get_group_members(p_group_id uuid)
returns table (
  member_id uuid, display_name text, avatar_url text, role text, status text, wishlist_filled boolean, is_me boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if not private.is_member(p_group_id) then perform private.err('NOT_MEMBER'); end if;
  return query
  select m.id,
    case when m.status = 'active' then p.display_name end,
    case when m.status = 'active' then p.avatar_url end,
    m.role, m.status,
    (exists (select 1 from public.wishlist_items i where i.member_id = m.id)
      or exists (select 1 from public.wishlists w where w.member_id = m.id and (btrim(w.do_not_gift) <> '' or btrim(w.sizes) <> ''))),
    m.user_id = auth.uid()
  from public.members m
  left join public.profiles p on p.id = m.user_id
  where m.group_id = p_group_id
  order by (m.role = 'organizer') desc, (m.status = 'active') desc, m.joined_at;
end $$;

-- ---------------------------------------------------------------- RPC 3.2 Вишлист

create function public.get_my_member_id(p_group_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid;
begin
  perform private.require_auth();
  v := private.my_member_id(p_group_id);
  if v is null then perform private.err('NOT_MEMBER'); end if;
  return v;
end $$;

-- ---------------------------------------------------------------- RPC 3.3 Исключения

create function public.list_exclusions(p_group_id uuid)
returns table (set_id uuid, member_ids uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  return query
  select s.id, array_agg(x.member_id order by x.member_id)
  from public.exclusion_sets s join public.exclusion_set_members x on x.set_id = s.id
  where s.group_id = p_group_id
  group by s.id, s.created_at
  order by s.created_at;
end $$;

create function public.add_exclusion(p_group_id uuid, p_member_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_set uuid;
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  if (select g.status from public.groups g where g.id = p_group_id) <> 'open' then perform private.err('GROUP_LOCKED'); end if;
  select array_agg(distinct u) into v_ids from unnest(coalesce(p_member_ids, '{}'::uuid[])) u;
  if coalesce(array_length(v_ids, 1), 0) < 2 then perform private.err('VALIDATION_FAILED', 'member_ids'); end if;
  if (select count(*) from public.members m where m.id = any (v_ids) and m.group_id = p_group_id and m.status = 'active')
     <> array_length(v_ids, 1) then
    perform private.err('VALIDATION_FAILED', 'member_ids');
  end if;
  insert into public.exclusion_sets (group_id) values (p_group_id) returning id into v_set;
  insert into public.exclusion_set_members (set_id, member_id) select v_set, u from unnest(v_ids) u;
  update public.groups set draw_failed_at = null where id = p_group_id;
  return v_set;
end $$;

create function public.remove_exclusion(p_set_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_group uuid;
begin
  perform private.require_auth();
  select s.group_id into v_group from public.exclusion_sets s where s.id = p_set_id;
  if v_group is null or not private.is_organizer(v_group) then perform private.err('NOT_FOUND'); end if;
  if (select g.status from public.groups g where g.id = v_group) <> 'open' then perform private.err('GROUP_LOCKED'); end if;
  delete from public.exclusion_sets where id = p_set_id;
  update public.groups set draw_failed_at = null where id = v_group;
end $$;

-- ---------------------------------------------------------------- права на функции

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema private to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema private revoke execute on functions from public, anon;
