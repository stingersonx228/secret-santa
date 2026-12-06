-- Лимиты на платные и тяжёлые API (ИИ-идеи, товар по ссылке) в базе, а не в памяти инстанса Vercel:
-- счётчик общий для всех инстансов и не обнуляется при холодном старте. Лимиты зашиты в функции,
-- клиент выбирает только вид запроса.
create table if not exists private.api_hits (
  user_id uuid not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists api_hits_user_kind_at on private.api_hits (user_id, kind, at);
alter table private.api_hits enable row level security;
revoke all on private.api_hits from public, anon, authenticated;

create or replace function public.api_rate_hit(p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_limit int;
  v_window interval;
  v_count int;
begin
  if v_user is null then
    perform private.err('NOT_AUTHENTICATED', null);
  end if;
  case p_kind
    when 'gift_ideas' then v_limit := 6;  v_window := interval '10 minutes';
    when 'unfurl'     then v_limit := 20; v_window := interval '10 minutes';
    else perform private.err('VALIDATION_FAILED', 'kind');
  end case;

  -- Сериализуем запросы одного пользователя одного вида, чтобы параллельные не проскочили мимо счётчика.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text || ':' || p_kind, 0));
  delete from private.api_hits where user_id = v_user and kind = p_kind and at < now() - v_window;
  select count(*) into v_count from private.api_hits where user_id = v_user and kind = p_kind;
  if v_count >= v_limit then
    return false;
  end if;
  insert into private.api_hits (user_id, kind) values (v_user, p_kind);
  return true;
end $$;

revoke execute on function public.api_rate_hit(text) from public, anon;
grant execute on function public.api_rate_hit(text) to authenticated;
