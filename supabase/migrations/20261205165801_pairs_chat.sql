-- Пара, статусы, анонимный чат (контракт §1.8, §1.9, §3.5–3.7).
-- Главное правило: в строке сообщения и в ответах получателю нет ни одного id дарителя.
-- Связь «чат → даритель» есть только в assignments, которую получатель не читает.

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats (id) on delete cascade,
  author_role text not null check (author_role in ('santa', 'recipient')),
  body text not null check (body = btrim(body) and char_length(body) between 1 and 2000),
  client_id uuid not null,
  created_at timestamptz not null default now(),
  unique (chat_id, client_id)
);
create index messages_chat_created_idx on public.messages (chat_id, created_at);

-- Отметка «прочитано» по стороне чата, без id людей.
create table public.chat_reads (
  chat_id uuid not null references public.chats (id) on delete cascade,
  side text not null check (side in ('santa', 'recipient')),
  last_read_at timestamptz not null default now(),
  primary key (chat_id, side)
);

alter table public.messages enable row level security;
alter table public.chat_reads enable row level security;
revoke all on public.messages, public.chat_reads from anon, authenticated;
grant select on public.messages to authenticated;

-- Моя роль в чате: 'santa', 'recipient' или null, если я не сторона этого чата.
create function private.chat_role(p_chat_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.chats c where c.id = p_chat_id and private.owns_member(c.receiver_member_id)) then 'recipient'
    when exists (select 1 from public.assignments a
                 where a.chat_id = p_chat_id and a.status = 'active' and private.owns_member(a.giver_member_id)) then 'santa'
  end
$$;

create policy messages_read on public.messages for select to authenticated
  using (private.chat_role(chat_id) is not null);

-- chat_reads: политик нет, только RPC.

-- ---------------------------------------------------------------- 3.5 Моя пара

create function public.get_my_assignment(p_group_id uuid)
returns table (
  assignment_id uuid, status text, receiver_member_id uuid, receiver_display_name text, receiver_avatar_url text,
  chat_id uuid, bought boolean, received boolean, revealed boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  return query
  select a.id, a.status, a.receiver_member_id, p.display_name, p.avatar_url, a.chat_id,
    a.bought_at is not null, a.received_at is not null, a.revealed_at is not null
  from public.assignments a
  join public.members r on r.id = a.receiver_member_id
  left join public.profiles p on p.id = r.user_id
  where a.giver_member_id = v_me and a.status = 'active';
end $$;

-- Для получателя: только чат, свой флаг «получено» и признак, что дарителя больше нет.
create function public.get_santa_chat(p_group_id uuid)
returns table (chat_id uuid, received boolean, santa_left boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  return query
  select c.id,
    coalesce((select a.received_at is not null from public.assignments a where a.chat_id = c.id and a.status = 'active'), false),
    not exists (select 1 from public.assignments a where a.chat_id = c.id and a.status = 'active')
  from public.chats c
  where c.receiver_member_id = v_me
  order by c.created_at desc
  limit 1;
end $$;

-- ---------------------------------------------------------------- 3.6 Статусы и прогресс

create function public.set_bought(p_group_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if p_value is null then perform private.err('VALIDATION_FAILED', 'value'); end if;
  update public.assignments a
  set bought_at = case when p_value then coalesce(a.bought_at, now()) end
  where a.group_id = p_group_id and a.status = 'active' and a.giver_member_id = private.my_member_id(p_group_id);
  if not found then perform private.err('NO_ASSIGNMENT'); end if;
end $$;

create function public.set_received(p_group_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if p_value is null then perform private.err('VALIDATION_FAILED', 'value'); end if;
  update public.assignments a
  set received_at = case when p_value then coalesce(a.received_at, now()) end
  where a.group_id = p_group_id and a.status = 'active' and a.receiver_member_id = private.my_member_id(p_group_id);
  if not found then perform private.err('NO_ASSIGNMENT'); end if;
end $$;

create function public.get_group_progress(p_group_id uuid)
returns table (total int, bought int, received int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  return query
  select count(*)::int, count(a.bought_at)::int, count(a.received_at)::int
  from public.assignments a where a.group_id = p_group_id and a.status = 'active';
end $$;

-- ---------------------------------------------------------------- 3.7 Чат

create function public.send_message(p_chat_id uuid, p_body text, p_client_id uuid) returns public.messages
language plpgsql security definer set search_path = '' as $$
declare
  v_role text;
  v_body text := btrim(coalesce(p_body, ''));
  v_msg public.messages;
begin
  perform private.require_auth();
  v_role := private.chat_role(p_chat_id);
  if v_role is null then perform private.err('NOT_FOUND'); end if;
  if p_client_id is null then perform private.err('VALIDATION_FAILED', 'client_id'); end if;

  -- Повтор с тем же client_id возвращает уже сохранённое сообщение.
  select * into v_msg from public.messages m where m.chat_id = p_chat_id and m.client_id = p_client_id;
  if found then return v_msg; end if;

  if char_length(v_body) not between 1 and 2000 then perform private.err('VALIDATION_FAILED', 'body'); end if;
  if (select count(*) from public.messages m
      where m.chat_id = p_chat_id and m.author_role = v_role and m.created_at > now() - interval '1 minute') >= 20 then
    perform private.err('RATE_LIMITED');
  end if;

  insert into public.messages (chat_id, author_role, body, client_id)
  values (p_chat_id, v_role, v_body, p_client_id)
  on conflict (chat_id, client_id) do nothing
  returning * into v_msg;
  if v_msg.id is null then
    select * into v_msg from public.messages m where m.chat_id = p_chat_id and m.client_id = p_client_id;
  end if;

  -- Своё сообщение прочитано автором.
  insert into public.chat_reads (chat_id, side, last_read_at) values (p_chat_id, v_role, v_msg.created_at)
  on conflict (chat_id, side) do update set last_read_at = greatest(public.chat_reads.last_read_at, excluded.last_read_at);
  return v_msg;
end $$;

create function public.mark_chat_read(p_chat_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  perform private.require_auth();
  v_role := private.chat_role(p_chat_id);
  if v_role is null then perform private.err('NOT_FOUND'); end if;
  insert into public.chat_reads (chat_id, side, last_read_at) values (p_chat_id, v_role, now())
  on conflict (chat_id, side) do update set last_read_at = excluded.last_read_at;
end $$;

create function public.get_unread_counts(p_group_id uuid)
returns table (as_santa int, as_recipient int)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  return query
  select
    (select count(*)::int from public.assignments a
       join public.messages m on m.chat_id = a.chat_id and m.author_role = 'recipient'
       left join public.chat_reads r on r.chat_id = a.chat_id and r.side = 'santa'
     where a.giver_member_id = v_me and a.status = 'active' and m.created_at > coalesce(r.last_read_at, '-infinity')),
    (select count(*)::int from public.chats c
       join public.messages m on m.chat_id = c.id and m.author_role = 'santa'
       left join public.chat_reads r on r.chat_id = c.id and r.side = 'recipient'
     where c.receiver_member_id = v_me and m.created_at > coalesce(r.last_read_at, '-infinity'));
end $$;

-- ---------------------------------------------------------------- права и Realtime

revoke execute on function private.chat_role(uuid) from public, anon;
grant execute on function private.chat_role(uuid) to authenticated; -- нужна политике messages_read
revoke execute on function public.get_my_assignment(uuid), public.get_santa_chat(uuid), public.set_bought(uuid, boolean),
  public.set_received(uuid, boolean), public.get_group_progress(uuid), public.send_message(uuid, text, uuid),
  public.mark_chat_read(uuid), public.get_unread_counts(uuid) from public, anon;
grant execute on function public.get_my_assignment(uuid), public.get_santa_chat(uuid), public.set_bought(uuid, boolean),
  public.set_received(uuid, boolean), public.get_group_progress(uuid), public.send_message(uuid, text, uuid),
  public.mark_chat_read(uuid), public.get_unread_counts(uuid) to authenticated;

-- Realtime: только messages (контракт §1.8). Подписчик получает события только своих чатов (RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
