-- Бонус ТЗ «Групповая складчина»: участники группы скидываются на один крупный подарок.
-- Реальных платежей и реквизитов нет: только обещанные суммы, отметка «перевёл» и статус сбора.
-- Главное правило: тот, кому собирают (если он из группы), не видит ни сбор, ни взносы — ни select'ом, ни через RPC.
-- С парами Тайного Санты складчина не связана: анонимность пар не затрагивается.

create table public.pools (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  -- Создатель ушёл до жеребьёвки — строка участника удаляется, сбором управляет организатор.
  creator_member_id uuid references public.members (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text check (note is null or char_length(note) <= 500),
  target_amount numeric(12, 2) not null check (target_amount > 0 and target_amount <= 9999999999),
  -- Валюта копируется из группы при создании: смена валюты группы не должна переписать уже обещанные суммы.
  currency text not null check (currency in ('KZT', 'RUB', 'USD', 'EUR')),
  -- Для кого: участник группы или человек не из группы (только имя). Ровно одно из двух.
  -- Получатель ушёл до жеребьёвки — сбор ему больше не нужен, удаляется вместе со взносами.
  recipient_member_id uuid references public.members (id) on delete cascade,
  recipient_name text check (recipient_name is null or char_length(btrim(recipient_name)) between 1 and 80),
  status text not null default 'collecting' check (status in ('collecting', 'collected', 'bought', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((recipient_member_id is null) <> (recipient_name is null))
);
create index pools_group_idx on public.pools (group_id, created_at);
create index pools_recipient_idx on public.pools (recipient_member_id);
create index pools_creator_idx on public.pools (creator_member_id);

create table public.pool_contributions (
  pool_id uuid not null references public.pools (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0 and amount <= 9999999999),
  transferred_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (pool_id, member_id)
);
create index pool_contributions_member_idx on public.pool_contributions (member_id);

create trigger pools_touch before update on public.pools for each row execute function private.touch_updated_at();
create trigger pool_contributions_touch before update on public.pool_contributions for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- помощники

-- Сбор виден активному участнику группы, если собирают не ему.
create function private.can_see_pool(p_pool_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pools p
    where p.id = p_pool_id and private.is_member(p.group_id)
      and (p.recipient_member_id is null or not private.owns_member(p.recipient_member_id)))
$$;

-- Статусом управляет создатель; если его в группе больше нет — организатор, чтобы сбор не повис.
create function private.manages_pool(p_creator_member_id uuid, p_group_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.owns_member(p_creator_member_id)
    or (private.is_organizer(p_group_id) and not exists (
      select 1 from public.members m where m.id = p_creator_member_id and m.status = 'active'))
$$;

-- Сумма: больше нуля, не больше потолка, не больше двух знаков после запятой (numeric(12,2) иначе молча округлит).
create function private.valid_amount(p_amount numeric, p_max numeric) returns boolean
language sql immutable set search_path = '' as $$
  select p_amount is not null and p_amount > 0 and p_amount <= p_max and p_amount = round(p_amount, 2)
$$;

-- Сбор для изменения взносов: виден, заблокирован на время транзакции, ещё не куплен и не отменён.
create function private.open_pool_for_update(p_pool_id uuid) returns public.pools
language plpgsql security definer set search_path = '' as $$
declare v_pool public.pools;
begin
  perform private.require_auth();
  if not private.can_see_pool(p_pool_id) then perform private.err('NOT_FOUND'); end if;
  select * into v_pool from public.pools where id = p_pool_id for update;
  if v_pool.status not in ('collecting', 'collected') then perform private.err('POOL_LOCKED', v_pool.status); end if;
  return v_pool;
end $$;

-- ---------------------------------------------------------------- RLS

alter table public.pools enable row level security;
alter table public.pool_contributions enable row level security;
revoke all on public.pools, public.pool_contributions from anon, authenticated;
grant select on public.pools, public.pool_contributions to authenticated;

create policy pools_read on public.pools for select to authenticated
  using (private.is_member(group_id) and (recipient_member_id is null or not private.owns_member(recipient_member_id)));
create policy pool_contributions_read on public.pool_contributions for select to authenticated
  using (private.can_see_pool(pool_id));

-- ---------------------------------------------------------------- RPC

create function public.create_pool(
  p_group_id uuid, p_title text, p_target_amount numeric,
  p_recipient_member_id uuid default null, p_recipient_name text default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_title text := btrim(coalesce(p_title, ''));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_name text := nullif(btrim(coalesce(p_recipient_name, '')), '');
  v_currency text;
  v_id uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  if char_length(v_title) not between 1 and 120 then perform private.err('VALIDATION_FAILED', 'title'); end if;
  if not private.valid_amount(p_target_amount, 9999999999) then perform private.err('VALIDATION_FAILED', 'target_amount'); end if;
  if char_length(coalesce(v_note, '')) > 500 then perform private.err('VALIDATION_FAILED', 'note'); end if;
  if (p_recipient_member_id is null) = (v_name is null) then perform private.err('VALIDATION_FAILED', 'recipient'); end if;
  if p_recipient_member_id is not null and (p_recipient_member_id = v_me or not exists (
    select 1 from public.members m where m.id = p_recipient_member_id and m.group_id = p_group_id and m.status = 'active'
  )) then
    perform private.err('VALIDATION_FAILED', 'recipient_member_id');
  end if;
  if v_name is not null and char_length(v_name) > 80 then perform private.err('VALIDATION_FAILED', 'recipient_name'); end if;
  -- Предел на создателя, а не на группу: общий счётчик выдал бы получателю, что для него есть скрытые сборы.
  if (select count(*) from public.pools p where p.creator_member_id = v_me and p.status in ('collecting', 'collected')) >= 10 then
    perform private.err('VALIDATION_FAILED', 'pool_limit');
  end if;

  select g.budget_currency into v_currency from public.groups g where g.id = p_group_id;
  insert into public.pools (group_id, creator_member_id, title, note, target_amount, currency, recipient_member_id, recipient_name)
  values (p_group_id, v_me, v_title, v_note, p_target_amount, v_currency, p_recipient_member_id, v_name)
  returning id into v_id;
  return v_id;
end $$;

-- Обещать взнос или изменить сумму. Новая сумма снимает отметку «перевёл»: переведена была старая.
create function public.pledge_to_pool(p_pool_id uuid, p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pool public.pools := private.open_pool_for_update(p_pool_id);
begin
  if not private.valid_amount(p_amount, v_pool.target_amount) then perform private.err('VALIDATION_FAILED', 'amount'); end if;
  insert into public.pool_contributions as c (pool_id, member_id, amount)
  values (p_pool_id, private.my_member_id(v_pool.group_id), p_amount)
  on conflict (pool_id, member_id) do update
    set amount = excluded.amount,
        transferred_at = case when c.amount = excluded.amount then c.transferred_at end;
end $$;

-- Отметить свой взнос переведённым или снять отметку. Только свой: чужие деньги участник не подтверждает.
create function public.set_contribution_transferred(p_pool_id uuid, p_transferred boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pool public.pools := private.open_pool_for_update(p_pool_id);
begin
  if p_transferred is null then perform private.err('VALIDATION_FAILED', 'transferred'); end if;
  update public.pool_contributions
  set transferred_at = case when p_transferred then coalesce(transferred_at, now()) end
  where pool_id = p_pool_id and member_id = private.my_member_id(v_pool.group_id);
  if not found then perform private.err('NOT_FOUND'); end if;
end $$;

-- Отозвать свой взнос. Повторный вызов ничего не ломает.
create function public.withdraw_contribution(p_pool_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pool public.pools := private.open_pool_for_update(p_pool_id);
begin
  delete from public.pool_contributions where pool_id = p_pool_id and member_id = private.my_member_id(v_pool.group_id);
end $$;

-- Статус: собираем ⇄ собрано → куплено; отменить можно до покупки. «Куплено» и «отменён» окончательны.
create function public.set_pool_status(p_pool_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pool public.pools;
begin
  perform private.require_auth();
  if not private.can_see_pool(p_pool_id) then perform private.err('NOT_FOUND'); end if;
  if p_status is null or p_status not in ('collecting', 'collected', 'bought', 'cancelled') then
    perform private.err('VALIDATION_FAILED', 'status');
  end if;
  select * into v_pool from public.pools where id = p_pool_id for update;
  if not private.manages_pool(v_pool.creator_member_id, v_pool.group_id) then perform private.err('NOT_POOL_CREATOR'); end if;
  if v_pool.status not in ('collecting', 'collected') then perform private.err('POOL_LOCKED', v_pool.status); end if;
  update public.pools set status = p_status where id = p_pool_id and status <> p_status;
end $$;

-- Сборы группы с итогами и моим взносом. Сборы, где получатель — я, не попадают сюда никак.
create function public.get_group_pools(p_group_id uuid)
returns table (
  pool_id uuid, title text, note text, target_amount numeric, currency text, status text,
  recipient_member_id uuid, recipient_name text, creator_member_id uuid, creator_name text, can_manage boolean,
  pledged_total numeric, transferred_total numeric, contributor_count int,
  my_amount numeric, my_transferred_at timestamptz, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  return query
  select p.id, p.title, p.note, p.target_amount, p.currency, p.status,
    p.recipient_member_id,
    -- Участник-получатель — его текущее имя (у ушедшего null), иначе имя, введённое при создании.
    case when p.recipient_member_id is null then p.recipient_name
      else (select pr.display_name from public.members rm join public.profiles pr on pr.id = rm.user_id
            where rm.id = p.recipient_member_id and rm.status = 'active') end,
    p.creator_member_id,
    (select pr.display_name from public.members cm join public.profiles pr on pr.id = cm.user_id
     where cm.id = p.creator_member_id and cm.status = 'active'),
    private.manages_pool(p.creator_member_id, p.group_id),
    coalesce((select sum(c.amount) from public.pool_contributions c where c.pool_id = p.id), 0),
    coalesce((select sum(c.amount) from public.pool_contributions c where c.pool_id = p.id and c.transferred_at is not null), 0),
    (select count(*)::int from public.pool_contributions c where c.pool_id = p.id),
    mine.amount, mine.transferred_at, p.created_at
  from public.pools p
  left join public.pool_contributions mine on mine.pool_id = p.id and mine.member_id = v_me
  where p.group_id = p_group_id and (p.recipient_member_id is null or p.recipient_member_id <> v_me)
  order by (p.status in ('collecting', 'collected')) desc, p.created_at desc;
end $$;

-- Взносы всех видимых сборов группы: кто сколько обещал и перевёл.
create function public.get_pool_contributions(p_group_id uuid)
returns table (
  pool_id uuid, member_id uuid, display_name text, avatar_url text, amount numeric, transferred_at timestamptz, is_me boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  return query
  select c.pool_id, c.member_id,
    case when m.status = 'active' then pr.display_name end,
    case when m.status = 'active' then pr.avatar_url end,
    c.amount, c.transferred_at, c.member_id = v_me
  from public.pool_contributions c
  join public.pools p on p.id = c.pool_id
  join public.members m on m.id = c.member_id
  left join public.profiles pr on pr.id = m.user_id
  where p.group_id = p_group_id and (p.recipient_member_id is null or p.recipient_member_id <> v_me)
  order by c.created_at;
end $$;

-- ---------------------------------------------------------------- права на функции

revoke execute on function
  public.create_pool(uuid, text, numeric, uuid, text, text), public.pledge_to_pool(uuid, numeric),
  public.set_contribution_transferred(uuid, boolean), public.withdraw_contribution(uuid),
  public.set_pool_status(uuid, text), public.get_group_pools(uuid), public.get_pool_contributions(uuid)
from public, anon;
grant execute on function
  public.create_pool(uuid, text, numeric, uuid, text, text), public.pledge_to_pool(uuid, numeric),
  public.set_contribution_transferred(uuid, boolean), public.withdraw_contribution(uuid),
  public.set_pool_status(uuid, text), public.get_group_pools(uuid), public.get_pool_contributions(uuid)
to authenticated;

revoke execute on function
  private.can_see_pool(uuid), private.manages_pool(uuid, uuid), private.valid_amount(numeric, numeric),
  private.open_pool_for_update(uuid)
from public, anon;
grant execute on function
  private.can_see_pool(uuid), private.manages_pool(uuid, uuid), private.valid_amount(numeric, numeric),
  private.open_pool_for_update(uuid)
to authenticated, service_role;
