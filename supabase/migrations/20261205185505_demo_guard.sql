-- Защита общих демо-аккаунтов (аудит 06.12): их нельзя удалить, им нельзя сменить пароль и почту,
-- а демо-группы каждую ночь пересоздаются. Иначе один посетитель ломает демо-вход всем.

create function private.is_demo_user(p_user_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from private.demo_heroes() h where h.user_id = p_user_id)
$$;

-- delete_my_account: демо-героя удалить нельзя.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_owned uuid[];
  m record;
begin
  if private.is_demo_user(v_uid) then perform private.err('DEMO_ACCOUNT'); end if;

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

  delete from auth.users where id = v_uid;
end $$;

-- Пароль и почту демо-героя меняет только сессия postgres (сид, pg_cron), а не Auth API (сессия supabase_auth_admin).
-- Именно session_user: в security definer функции current_user всегда равен владельцу.
create function private.guard_demo_credentials() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_demo_user(old.id) and session_user <> 'postgres' then
    new.encrypted_password := old.encrypted_password;
    new.email := old.email;
  end if;
  return new;
end $$;

do $$
begin
  -- На локальном стенде у auth.users нет encrypted_password: там защита не нужна.
  if exists (select 1 from information_schema.columns
             where table_schema = 'auth' and table_name = 'users' and column_name = 'encrypted_password') then
    create trigger demo_credentials_guard before update on auth.users
      for each row execute function private.guard_demo_credentials();
  end if;
  -- Ночной сброс демо в 02:00 по Алматы.
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('demo-reset', '0 21 * * *', 'select private.seed_demo_data()');
  end if;
end $$;

revoke execute on function private.is_demo_user(uuid), private.guard_demo_credentials() from public, anon, authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
