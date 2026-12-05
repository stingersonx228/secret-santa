-- Демо-данные для жюри (контракт §5.1). Только для postgres: клиентам функции недоступны.
-- Пароль демо-аккаунтов в git не попадает: его передают аргументом при вызове
--   select private.seed_demo_users('<DEMO_USERS_PASSWORD>'); select private.seed_demo_data();
-- Обе функции идемпотентны, повторный вызов освежает даты от now().

-- Внутренние функции RPC клиентам не нужны: их вызывают SECURITY DEFINER функции от имени владельца.
revoke execute on function private.drop_member_before_draw(uuid, uuid) from authenticated;
revoke execute on function private.new_invite_code() from authenticated;
revoke execute on function private.handle_new_user() from authenticated;
revoke execute on function private.touch_updated_at() from authenticated;

create function private.demo_heroes()
returns table (hero text, user_id uuid, display_name text)
language sql immutable set search_path = '' as $$
  values
    ('aliya',  'de000000-0000-4000-8000-000000000001'::uuid, 'Алия'),
    ('bekzat', 'de000000-0000-4000-8000-000000000002'::uuid, 'Бекзат'),
    ('dana',   'de000000-0000-4000-8000-000000000003'::uuid, 'Дана'),
    ('erlan',  'de000000-0000-4000-8000-000000000004'::uuid, 'Ерлан'),
    ('zhanar', 'de000000-0000-4000-8000-000000000005'::uuid, 'Жанар'),
    ('timur',  'de000000-0000-4000-8000-000000000006'::uuid, 'Тимур')
$$;

-- Аккаунты в auth (только прод Supabase: нужна полная схема auth).
create function private.seed_demo_users(p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare h record;
begin
  if p_password is null or char_length(p_password) < 16 then
    raise exception 'demo password must be at least 16 chars';
  end if;
  for h in select * from private.demo_heroes() loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', h.user_id, 'authenticated', 'authenticated',
      h.hero || '@demo.santa.test', extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"],"demo":true}'::jsonb,
      jsonb_build_object('display_name', h.display_name, 'locale', 'ru'),
      now(), now(), '', '', '', ''
    )
    on conflict (id) do update set encrypted_password = excluded.encrypted_password, updated_at = now();

    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (h.user_id::text, h.user_id,
      jsonb_build_object('sub', h.user_id::text, 'email', h.hero || '@demo.santa.test', 'email_verified', true),
      'email', now(), now(), now())
    on conflict (provider_id, provider) do nothing;
  end loop;
end $$;

-- Профили и демо-группы. Пересоздаёт группы Алии с именем «Демо: …».
create function private.seed_demo_data() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_aliya constant uuid := 'de000000-0000-4000-8000-000000000001';
  v_group uuid;
  m record;
  v_ids uuid[];
  v_set uuid;
begin
  insert into public.profiles (id, display_name, locale)
  select h.user_id, h.display_name, 'ru' from private.demo_heroes() h
  on conflict (id) do update set display_name = excluded.display_name;

  delete from public.groups g where g.owner_id = v_aliya and g.name like 'Демо:%';

  -- 1. До жеребьёвки: вишлисты у 4 из 6, исключение Бекзат и Дана.
  insert into public.groups (name, budget_amount, budget_currency, draw_at, exchange_at, invite_code, owner_id)
  values ('Демо: до жеребьёвки', 10000, 'KZT', now() + interval '2 days', now() + interval '9 days',
    private.new_invite_code(), v_aliya)
  returning id into v_group;

  insert into public.members (group_id, user_id, role, joined_at)
  select v_group, h.user_id, case when h.hero = 'aliya' then 'organizer' else 'participant' end,
    now() - interval '1 day' + (row_number() over ()) * interval '7 minutes'
  from private.demo_heroes() h;
  insert into public.wishlists (member_id) select id from public.members where group_id = v_group;

  for m in
    select mm.id, h.hero from public.members mm join private.demo_heroes() h on h.user_id = mm.user_id
    where mm.group_id = v_group
  loop
    case m.hero
      when 'aliya' then
        update public.wishlists set do_not_gift = 'Свечи и ароматы, сладкое', sizes = 'S, обувь 37' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, comment, price_text, position) values
          (m.id, 'Плёночный фотоаппарат', 'Подойдёт любой рабочий, можно с барахолки', 'до 10 000 ₸', 0),
          (m.id, 'Книга «Абай жолы»', 'Хорошее издание в твёрдой обложке', null, 1);
      when 'bekzat' then
        update public.wishlists set do_not_gift = 'Алкоголь', sizes = 'L' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, url, position) values
          (m.id, 'Термокружка', 'https://example.com/thermo-mug', 0),
          (m.id, 'Настольная игра на двоих', null, 1);
      when 'erlan' then
        update public.wishlists set sizes = 'XL, перчатки 10' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, comment, position) values
          (m.id, 'Тёплые перчатки для бега', 'Чёрные или тёмно-синие', 0);
      when 'zhanar' then
        update public.wishlists set do_not_gift = 'Косметику, у меня аллергия' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, price_text, position) values
          (m.id, 'Набор для каллиграфии', '5 000–8 000 ₸', 0),
          (m.id, 'Комнатное растение в горшке', null, 1),
          (m.id, 'Пазл на 1000 деталей', null, 2);
      else null;
    end case;
  end loop;

  select array_agg(mm.id) into v_ids from public.members mm
  join private.demo_heroes() h on h.user_id = mm.user_id
  where mm.group_id = v_group and h.hero in ('bekzat', 'dana');
  insert into public.exclusion_sets (group_id) values (v_group) returning id into v_set;
  insert into public.exclusion_set_members (set_id, member_id) select v_set, unnest(v_ids);
end $$;

revoke execute on function private.demo_heroes() from public, anon, authenticated;
revoke execute on function private.seed_demo_users(text) from public, anon, authenticated;
revoke execute on function private.seed_demo_data() from public, anon, authenticated;
