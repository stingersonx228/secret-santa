-- Жеребьёвка (контракт §3.4, SPEC 3.4).
-- Алгоритм: случайная перестановка (Фишер–Йетс на криптостойких байтах) с отбраковкой, пока не выйдет
-- допустимая. Это даёт ровно равномерное распределение по всем допустимым вариантам. Если исключений
-- так много, что за MAX_TRIES попыток допустимой перестановки нет, ищем паросочетание (алгоритм Куна
-- со случайным порядком): результат допустимый, но уже не строго равномерный.
-- Невозможность доказываем максимальным паросочетанием, а по теореме Холла называем участников,
-- которым не хватает получателей (details DRAW_IMPOSSIBLE = JSON-массив их member_id).

-- Случайное целое в [1, k] из криптостойкого генератора.
create function private.rand_int(k int) returns int
language plpgsql volatile set search_path = '' as $$
declare b bytea := extensions.gen_random_bytes(4);
begin
  return 1 + (((get_byte(b, 0)::bigint << 24) | (get_byte(b, 1) << 16) | (get_byte(b, 2) << 8) | get_byte(b, 3)) % k)::int;
end $$;

-- Случайная перестановка чисел 1..n.
create function private.shuffled(n int) returns int[]
language plpgsql volatile set search_path = '' as $$
declare
  a int[] := array(select generate_series(1, n));
  j int;
  t int;
begin
  for i in reverse n..2 loop
    j := private.rand_int(i);
    t := a[i]; a[i] := a[j]; a[j] := t;
  end loop;
  return a;
end $$;

-- Максимальное паросочетание «даритель → получатель». allowed: n*n, элемент (g-1)*n + r.
-- Возвращает массив match_g (получатель для каждого дарителя, 0 если нет).
create function private.max_matching(n int, allowed boolean[], g_order int[], r_order int[]) returns int[]
language plpgsql volatile set search_path = '' as $$
declare
  match_g int[] := array_fill(0, array[n]);
  match_r int[] := array_fill(0, array[n]);
  parent int[];
  seen boolean[];
  queue int[];
  head int;
  u int; x int; v int; g int; prev int;
  found int;
begin
  foreach u in array g_order loop
    parent := array_fill(0, array[n]);
    seen := array_fill(false, array[n]);
    queue := array[u];
    head := 1;
    found := 0;
    while head <= coalesce(array_length(queue, 1), 0) and found = 0 loop
      x := queue[head];
      head := head + 1;
      foreach v in array r_order loop
        if allowed[(x - 1) * n + v] and not seen[v] then
          seen[v] := true;
          parent[v] := x;
          if match_r[v] = 0 then found := v; exit; end if;
          queue := queue || match_r[v];
        end if;
      end loop;
    end loop;
    v := found;
    while v <> 0 loop
      g := parent[v];
      prev := match_g[g];
      match_r[v] := g;
      match_g[g] := v;
      v := prev;
    end loop;
  end loop;
  return match_g;
end $$;

-- Состояние группы для жеребьёвки: участники по порядку и матрица разрешённых пар.
create function private.draw_inputs(p_group_id uuid, out member_ids uuid[], out allowed boolean[])
language plpgsql stable security definer set search_path = '' as $$
declare n int;
begin
  select coalesce(array_agg(m.id order by m.joined_at, m.id), '{}') into member_ids
  from public.members m where m.group_id = p_group_id and m.status = 'active' and m.user_id is not null;
  n := coalesce(array_length(member_ids, 1), 0);
  select coalesce(array_agg(
    gi <> ri and not exists (
      select 1 from public.exclusion_set_members a
      join public.exclusion_set_members b on b.set_id = a.set_id
      where a.member_id = member_ids[gi] and b.member_id = member_ids[ri])
    order by gi, ri), '{}')
  into allowed
  from generate_series(1, n) gi, generate_series(1, n) ri;
end $$;

-- Участники, которым не хватает получателя (множество Холла), или пустой массив, если жеребьёвка возможна.
create function private.draw_blocked(member_ids uuid[], allowed boolean[]) returns uuid[]
language plpgsql volatile set search_path = '' as $$
declare
  n int := coalesce(array_length(member_ids, 1), 0);
  ids int[] := array(select generate_series(1, n));
  match_g int[];
  match_r int[];
  reached boolean[];
  queue int[] := '{}';
  head int := 1;
  x int; v int;
begin
  if n = 0 then return '{}'; end if;
  match_g := private.max_matching(n, allowed, ids, ids);
  match_r := array_fill(0, array[n]);
  for x in 1..n loop
    if match_g[x] > 0 then match_r[match_g[x]] := x; end if;
  end loop;
  reached := array_fill(false, array[n]);
  for x in 1..n loop
    if match_g[x] = 0 then reached[x] := true; queue := queue || x; end if;
  end loop;
  -- От дарителей без пары идём по чередующимся путям: все достигнутые дарители вместе имеют меньше получателей, чем их самих.
  while head <= coalesce(array_length(queue, 1), 0) loop
    x := queue[head];
    head := head + 1;
    for v in 1..n loop
      if allowed[(x - 1) * n + v] and match_r[v] > 0 and not reached[match_r[v]] then
        reached[match_r[v]] := true;
        queue := queue || match_r[v];
      end if;
    end loop;
  end loop;
  return coalesce(array(select member_ids[i] from generate_series(1, n) i where reached[i] order by i), '{}');
end $$;

-- Пары без сохранения. Ошибки: TOO_FEW_MEMBERS, DRAW_IMPOSSIBLE.
create function private.compute_draw(p_group_id uuid)
returns table (giver_member_id uuid, receiver_member_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  max_tries constant int := 2000;
  inp record;
  n int;
  p int[];
  ok boolean;
  blocked uuid[];
begin
  select * into inp from private.draw_inputs(p_group_id);
  n := coalesce(array_length(inp.member_ids, 1), 0);
  if n < 3 then perform private.err('TOO_FEW_MEMBERS', n::text); end if;

  for attempt in 1..max_tries loop
    p := private.shuffled(n);
    ok := true;
    for g in 1..n loop
      if not inp.allowed[(g - 1) * n + p[g]] then ok := false; exit; end if;
    end loop;
    if ok then
      return query select inp.member_ids[g], inp.member_ids[p[g]] from generate_series(1, n) g;
      return;
    end if;
  end loop;

  blocked := private.draw_blocked(inp.member_ids, inp.allowed);
  if cardinality(blocked) > 0 then
    perform private.err('DRAW_IMPOSSIBLE', to_jsonb(blocked)::text, 'remove_exclusions');
  end if;
  p := private.max_matching(n, inp.allowed, private.shuffled(n), private.shuffled(n));
  return query select inp.member_ids[g], inp.member_ids[p[g]] from generate_series(1, n) g;
end $$;

-- Провести жеребьёвку и сохранить пары. Вызывающий отвечает за права; строка группы блокируется здесь.
create function private.perform_draw(p_group_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_count int := 0;
  r record;
  v_chat uuid;
begin
  select g.status into v_status from public.groups g where g.id = p_group_id for update;
  if not found then perform private.err('NOT_FOUND'); end if;
  if v_status <> 'open' then perform private.err('DRAW_ALREADY_DONE'); end if;
  for r in select * from private.compute_draw(p_group_id) loop
    insert into public.chats (group_id, receiver_member_id) values (p_group_id, r.receiver_member_id) returning id into v_chat;
    insert into public.assignments (group_id, giver_member_id, receiver_member_id, chat_id)
    values (p_group_id, r.giver_member_id, r.receiver_member_id, v_chat);
    v_count := v_count + 1;
  end loop;
  update public.groups set status = 'drawn', drawn_at = now(), draw_failed_at = null where id = p_group_id;
  return v_count;
end $$;

create function public.draw_check(p_group_id uuid)
returns table (participant_count int, feasible boolean, small_group_warning boolean, blocked_member_ids uuid[])
language plpgsql volatile security definer set search_path = '' as $$
declare
  inp record;
  n int;
  blocked uuid[];
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  select * into inp from private.draw_inputs(p_group_id);
  n := coalesce(array_length(inp.member_ids, 1), 0);
  blocked := case when n >= 3 then private.draw_blocked(inp.member_ids, inp.allowed) else '{}'::uuid[] end;
  return query select n, n >= 3 and cardinality(blocked) = 0, n = 3, blocked;
end $$;

create function public.run_draw(p_group_id uuid)
returns table (status text, drawn_at timestamptz, participant_count int)
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  v_count := private.perform_draw(p_group_id);
  return query select g.status, g.drawn_at, v_count from public.groups g where g.id = p_group_id;
end $$;

-- Автозапуск: группы, у которых наступил draw_at. Каждая группа в своей подтранзакции:
-- ошибка одной не мешает остальным. Невозможная жеребьёвка ставит draw_failed_at и больше не повторяется,
-- пока организатор не поменяет состав, исключения или дату (они сбрасывают draw_failed_at).
create function private.auto_draw() returns int
language plpgsql security definer set search_path = '' as $$
declare
  g record;
  v_done int := 0;
begin
  for g in
    select x.id from public.groups x
    where x.status = 'open' and x.draw_at <= now() and x.draw_failed_at is null
    order by x.draw_at
  loop
    begin
      perform private.perform_draw(g.id);
      v_done := v_done + 1;
    exception when sqlstate 'P0001' then
      if sqlerrm in ('DRAW_IMPOSSIBLE', 'TOO_FEW_MEMBERS') then
        update public.groups set draw_failed_at = now() where id = g.id;
      elsif sqlerrm <> 'DRAW_ALREADY_DONE' then
        raise warning 'auto_draw % failed: %', g.id, sqlerrm;
      end if;
    when others then
      raise warning 'auto_draw % failed: % %', g.id, sqlstate, sqlerrm;
    end;
  end loop;
  return v_done;
end $$;

revoke execute on function private.rand_int(int), private.shuffled(int), private.max_matching(int, boolean[], int[], int[]),
  private.draw_inputs(uuid), private.draw_blocked(uuid[], boolean[]), private.compute_draw(uuid),
  private.perform_draw(uuid), private.auto_draw() from public, anon, authenticated;
revoke execute on function public.draw_check(uuid), public.run_draw(uuid) from public, anon;
grant execute on function public.draw_check(uuid), public.run_draw(uuid) to authenticated;

-- Расписание: раз в 5 минут (контракт §6). На локальном стенде pg_cron нет, там шаг пропускается.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('auto-draw', '*/5 * * * *', 'select private.auto_draw()');
  end if;
end $$;
