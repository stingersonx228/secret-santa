-- Бонус «Корпоративный режим»: группы до 500 человек и импорт списка участников (контракт §3.11).
-- 1. Жеребьёвка на 500: матрица разрешённых пар строилась n² подзапросами (3 с на 500 участниках),
--    теперь заполняется массивом и одним проходом по исключениям. Результат тот же.
-- 2. Предел 500 активных участников: дальше жеребьёвка и экраны не рассчитаны, код GROUP_FULL.
-- 3. Приглашения по списку «Имя; почта»: видит и пишет только организатор, писем нет.
--    Когда человек с этой почтой вступает по ссылке или коду, приглашение помечается «вступил».

-- ---------------------------------------------------------------- 1. быстрая матрица жеребьёвки

create or replace function private.draw_inputs(p_group_id uuid, out member_ids uuid[], out allowed boolean[])
language plpgsql stable security definer set search_path = '' as $$
declare
  n int;
  r record;
begin
  select coalesce(array_agg(m.id order by m.joined_at, m.id), '{}') into member_ids
  from public.members m where m.group_id = p_group_id and m.status = 'active' and m.user_id is not null;
  n := coalesce(array_length(member_ids, 1), 0);
  if n = 0 then allowed := '{}'; return; end if;
  -- Всё разрешено, кроме себя и пар из одного набора исключений. Присваивание элемента массива в plpgsql O(1).
  allowed := array_fill(true, array[n * n]);
  for i in 1..n loop allowed[(i - 1) * n + i] := false; end loop;
  for r in
    with idx as (select u.id, u.ord::int as ord from unnest(member_ids) with ordinality u(id, ord))
    select distinct a.ord as gi, b.ord as ri
    from public.exclusion_sets s
    join public.exclusion_set_members x on x.set_id = s.id
    join public.exclusion_set_members y on y.set_id = s.id and y.member_id <> x.member_id
    join idx a on a.id = x.member_id
    join idx b on b.id = y.member_id
    where s.group_id = p_group_id
  loop
    allowed[(r.gi - 1) * n + r.ri] := false;
  end loop;
end $$;

-- ---------------------------------------------------------------- 2. предел размера группы

create function private.members_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- join_group держит строку группы for update, так что подсчёт не гонится с соседним вступлением.
  if new.status = 'active' and (
    select count(*) from public.members m where m.group_id = new.group_id and m.status = 'active'
  ) >= 500 then
    perform private.err('GROUP_FULL', '500');
  end if;
  return new;
end $$;

create trigger members_limit before insert on public.members
for each row execute function private.members_limit();

-- ---------------------------------------------------------------- 3. приглашения

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  name text not null default '' check (char_length(name) <= 50),
  joined_member_id uuid references public.members (id) on delete set null,
  joined_at timestamptz,
  -- Для будущей рассылки: письмо ещё не отправлялось, пока email_sent_at пуст. Кода отправки нет.
  email_sent_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, email)
);
create index group_invites_unsent_idx on public.group_invites (created_at)
  where email_sent_at is null and joined_member_id is null;

alter table public.group_invites enable row level security;
revoke all on public.group_invites from anon, authenticated;
grant select on public.group_invites to authenticated;
create policy group_invites_organizer on public.group_invites for select to authenticated
  using (private.is_organizer(group_id));

-- Вступил человек: его приглашение в эту группу (по почте аккаунта) помечается.
create function private.mark_invite_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then return new; end if;
  update public.group_invites i set joined_member_id = new.id, joined_at = now()
  where i.group_id = new.group_id and i.joined_member_id is null
    and i.email = (select lower(u.email) from auth.users u where u.id = new.user_id);
  return new;
end $$;

create trigger members_mark_invite after insert on public.members
for each row execute function private.mark_invite_joined();

-- Импорт: строка на человека, поля через «;», «,» или таб, порядок «Имя; почта» или «почта; имя».
-- Первая строка без «@» считается заголовком. Почта приводится к нижнему регистру.
-- Итог: добавлено, уже в группе, уже приглашены, повторы внутри списка, ошибки строк [{line, reason}].
create function public.import_group_invites(p_group_id uuid, p_text text)
returns table (added int, already_member int, already_invited int, duplicates int, errors jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  max_rows constant int := 500;
  max_total constant int := 1000;
  v_uid uuid := private.require_auth();
  v_status text;
  v_member_emails text[];
  v_seen text[] := '{}';
  v_new_emails text[] := '{}';
  v_new_names text[] := '{}';
  v_errors jsonb := '[]';
  v_added int := 0;
  v_member int := 0;
  v_invited int := 0;
  v_dup int := 0;
  v_first boolean := true;
  r record;
  v_line text;
  v_delim text;
  v_fields text[];
  v_f text;
  v_emails text[];
  v_names text[];
  v_email text;
  v_name text;
begin
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  select g.status into v_status from public.groups g where g.id = p_group_id for update;
  if v_status <> 'open' then perform private.err('GROUP_LOCKED'); end if;
  if p_text is null or char_length(p_text) > 100000 then perform private.err('VALIDATION_FAILED', 'text'); end if;

  if (select count(*) from regexp_split_to_table(p_text, E'\r?\n|\r') l where btrim(l, E' \t﻿') <> '') > max_rows then
    perform private.err('VALIDATION_FAILED', 'rows', max_rows::text);
  end if;

  select coalesce(array_agg(lower(u.email)), '{}') into v_member_emails
  from public.members m join auth.users u on u.id = m.user_id
  where m.group_id = p_group_id and m.status = 'active' and u.email is not null;

  for r in select l, ord::int as ord from regexp_split_to_table(p_text, E'\r?\n|\r') with ordinality t(l, ord) loop
    v_line := btrim(replace(r.l, E'﻿', ''), E' \t');
    continue when v_line = '';
    v_delim := case when position(E'\t' in v_line) > 0 then E'\t'
                    when position(';' in v_line) > 0 then ';'
                    when position(',' in v_line) > 0 then ',' end;
    v_fields := case when v_delim is null then array[v_line] else string_to_array(v_line, v_delim) end;
    v_emails := '{}';
    v_names := '{}';
    foreach v_f in array v_fields loop
      v_f := btrim(v_f, E' \t"''');
      continue when v_f = '';
      if position('@' in v_f) > 0 then v_emails := v_emails || lower(v_f); else v_names := v_names || v_f; end if;
    end loop;

    if cardinality(v_emails) = 0 then
      -- Заголовок вида «Имя;Почта» в первой строке не ошибка.
      if not v_first then v_errors := v_errors || jsonb_build_object('line', r.ord, 'reason', 'email'); end if;
      v_first := false;
      continue;
    end if;
    v_first := false;
    if cardinality(v_emails) > 1 then
      v_errors := v_errors || jsonb_build_object('line', r.ord, 'reason', 'format');
      continue;
    end if;
    v_email := v_emails[1];
    -- Имя с запятой внутри («Иванов, Иван») при разделителе «,» распадается на поля: склеиваем обратно.
    v_name := array_to_string(v_names, ', ');
    if char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:].]{2,}$' or v_email ~ '\.\.' then
      v_errors := v_errors || jsonb_build_object('line', r.ord, 'reason', 'email');
      continue;
    end if;
    if char_length(v_name) > 50 then
      v_errors := v_errors || jsonb_build_object('line', r.ord, 'reason', 'name');
      continue;
    end if;

    if v_email = any (v_seen) then v_dup := v_dup + 1; continue; end if;
    v_seen := v_seen || v_email;
    if v_email = any (v_member_emails) then v_member := v_member + 1; continue; end if;
    if exists (select 1 from public.group_invites i where i.group_id = p_group_id and i.email = v_email) then
      v_invited := v_invited + 1;
      continue;
    end if;
    v_new_emails := v_new_emails || v_email;
    v_new_names := v_new_names || v_name;
  end loop;

  v_added := cardinality(v_new_emails);
  if v_added > 0 then
    if (select count(*) from public.group_invites i where i.group_id = p_group_id) + v_added > max_total then
      perform private.err('VALIDATION_FAILED', 'invites_total', max_total::text);
    end if;
    insert into public.group_invites (group_id, email, name, created_by)
    select p_group_id, e, n, v_uid from unnest(v_new_emails, v_new_names) u(e, n);
  end if;

  return query select v_added, v_member, v_invited, v_dup, v_errors;
end $$;

-- Список приглашений со статусом: pending (ждёт) или joined (вступил). Только организатор.
create function public.get_group_invites(p_group_id uuid)
returns table (invite_id uuid, email text, name text, status text, joined_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  return query
  select i.id, i.email, i.name, case when i.joined_member_id is null then 'pending' else 'joined' end, i.joined_at, i.created_at
  from public.group_invites i
  where i.group_id = p_group_id
  order by (i.joined_member_id is null) desc, i.created_at, i.email;
end $$;

-- Удалить приглашение (опечатка в почте, передумали). Только организатор; после жеребьёвки тоже можно.
create function public.remove_group_invite(p_invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_group uuid;
begin
  perform private.require_auth();
  select i.group_id into v_group from public.group_invites i where i.id = p_invite_id;
  if v_group is null or not private.is_organizer(v_group) then perform private.err('NOT_FOUND'); end if;
  delete from public.group_invites where id = p_invite_id;
end $$;

revoke execute on function private.members_limit(), private.mark_invite_joined() from public, anon, authenticated;
revoke execute on function public.import_group_invites(uuid, text), public.get_group_invites(uuid),
  public.remove_group_invite(uuid) from public, anon;
grant execute on function public.import_group_invites(uuid, text), public.get_group_invites(uuid),
  public.remove_group_invite(uuid) to authenticated;
