-- Демо-герои и демо-группы получают свои имена. Прежний набор (Алия, Бекзат, Дана…, «Демо: до жеребьёвки»)
-- совпал один в один с другой командой хакатона; ключи, почта и названия меняются, uuid остаются.

create or replace function private.demo_heroes()
returns table (hero text, user_id uuid, display_name text)
language sql immutable set search_path = '' as $$
  values
    ('tomiris', 'de000000-0000-4000-8000-000000000001'::uuid, 'Томирис'),
    ('askhat',  'de000000-0000-4000-8000-000000000002'::uuid, 'Асхат'),
    ('malika',  'de000000-0000-4000-8000-000000000003'::uuid, 'Малика'),
    ('ilyas',   'de000000-0000-4000-8000-000000000004'::uuid, 'Ильяс'),
    ('aisulu',  'de000000-0000-4000-8000-000000000005'::uuid, 'Айсулу'),
    ('rustem',  'de000000-0000-4000-8000-000000000006'::uuid, 'Рустем')
$$;

-- Почта демо-аккаунтов видна в профиле, поэтому меняем и её. Сессия миграции: postgres, защитный триггер пропускает.
do $$
declare h record;
begin
  for h in select * from private.demo_heroes() loop
    update auth.users
      set email = h.hero || '@demo.santa.test',
          raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('display_name', h.display_name)
    where id = h.user_id;
  end loop;
  -- У входа по паролю почта хранится ещё и в identities (на проде; локально таблицы может не быть).
  if exists (select 1 from information_schema.columns
             where table_schema = 'auth' and table_name = 'identities' and column_name = 'identity_data') then
    update auth.identities i
      set identity_data = i.identity_data || jsonb_build_object('email', dh.hero || '@demo.santa.test')
    from private.demo_heroes() dh
    where i.user_id = dh.user_id and i.provider = 'email';
  end if;
end $$;

create or replace function private.seed_demo_drawn(p_name text, p_draw_at timestamptz, p_exchange_at timestamptz, p_reveal int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tomiris constant uuid := 'de000000-0000-4000-8000-000000000001';
  v_group uuid;
  a record;
  i int := 0;
  v_past boolean := p_exchange_at < now();
  santa_lines constant text[] := array[
    'Привет! Я твой Тайный Санта. Ты больше любишь чай или кофе?',
    'Привет! Подскажи, какой у тебя любимый цвет?',
    'Хо-хо! Есть хобби, о котором мало кто знает?',
    'Привет! Ты больше домосед или любишь выбираться куда-нибудь?',
    'Привет! Есть что-то, что давно хочешь, но жалко на себя тратить?',
    'Привет! Книги, игры или что-то для дома?'];
  recipient_lines constant text[] := array[
    'Кофе, и побольше! Спасибо, что спросил(а)',
    'Тёмно-зелёный. Интересно, что ты задумал(а)',
    'Рисую акварелью по вечерам, но это секрет',
    'Скорее домосед, особенно зимой',
    'Хорошие наушники, но это дорого, не надо',
    'Настолки! Мы с друзьями играем по пятницам'];
  thanks_lines constant text[] := array[
    'Спасибо огромное, это было очень в точку!',
    'Санта, ты лучший, я в восторге',
    'Как ты угадал(а)? Очень приятно'];
begin
  insert into public.groups (name, budget_amount, budget_currency, draw_at, exchange_at, invite_code, owner_id)
  values (p_name, 10000, 'KZT', now() + interval '1 day', now() + interval '2 days', private.new_invite_code(), v_tomiris)
  returning id into v_group;

  insert into public.members (group_id, user_id, role, joined_at)
  select v_group, h.user_id, case when h.hero = 'tomiris' then 'organizer' else 'participant' end,
    p_draw_at - interval '1 day' + (row_number() over ()) * interval '7 minutes'
  from private.demo_heroes() h;

  insert into public.wishlists (member_id, sizes)
  select m.id, case h.hero when 'tomiris' then 'S' when 'askhat' then 'L' when 'ilyas' then 'XL' else '' end
  from public.members m join private.demo_heroes() h on h.user_id = m.user_id where m.group_id = v_group;

  insert into public.wishlist_items (member_id, title, comment, position)
  select m.id, w.title, w.comment, 0
  from public.members m
  join private.demo_heroes() h on h.user_id = m.user_id
  join (values
    ('tomiris', 'Плёночный фотоаппарат', 'Любой рабочий'),
    ('askhat', 'Термокружка', null),
    ('malika', 'Акварельные краски', 'Можно детский набор, серьёзно'),
    ('ilyas', 'Перчатки для бега', 'Чёрные'),
    ('aisulu', 'Набор для каллиграфии', null),
    ('rustem', 'Настольная игра на компанию', 'Не монополия')) w(hero, title, comment) on w.hero = h.hero
  where m.group_id = v_group;

  perform private.perform_draw(v_group);
  update public.groups set draw_at = p_draw_at, exchange_at = p_exchange_at, drawn_at = p_draw_at where id = v_group;
  update public.assignments set created_at = p_draw_at where group_id = v_group;
  update public.chats set created_at = p_draw_at where group_id = v_group;

  for a in select * from public.assignments where group_id = v_group order by giver_member_id loop
    i := i + 1;
    insert into public.messages (chat_id, author_role, body, client_id, created_at) values
      (a.chat_id, 'santa', santa_lines[i], gen_random_uuid(), p_draw_at + interval '2 hours' + i * interval '13 minutes'),
      (a.chat_id, 'recipient', recipient_lines[i], gen_random_uuid(), p_draw_at + interval '3 hours' + i * interval '17 minutes');
    update public.assignments set
      bought_at = case when v_past or i % 2 = 0 then p_draw_at + interval '1 day' end,
      received_at = case when v_past and i <= 4 then p_exchange_at - interval '30 minutes' end,
      revealed_at = case when v_past and i <= p_reveal then p_exchange_at + i * interval '5 minutes' end
    where id = a.id;
    if v_past and i <= 3 then
      insert into public.messages (chat_id, author_role, body, client_id, created_at)
      values (a.chat_id, 'recipient', thanks_lines[i], gen_random_uuid(), p_exchange_at - interval '20 minutes');
    end if;
  end loop;
  return v_group;
end $$;

revoke execute on function private.seed_demo_drawn(text, timestamptz, timestamptz, int) from public, anon, authenticated;

create or replace function private.seed_demo_data() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_tomiris constant uuid := 'de000000-0000-4000-8000-000000000001';
  v_group uuid;
  m record;
  v_ids uuid[];
  v_set uuid;
begin
  insert into public.profiles (id, display_name, avatar_url, locale)
  select h.user_id, h.display_name, null, 'ru' from private.demo_heroes() h
  on conflict (id) do update set display_name = excluded.display_name, avatar_url = null, locale = 'ru';

  -- Демо-аккаунты общие: всё, во что они вступили или что создали, считается демо и пересоздаётся.
  delete from public.groups g
  where g.id in (select mm.group_id from public.members mm where mm.user_id in (select h.user_id from private.demo_heroes() h));

  -- 1. До жеребьёвки: вишлисты у 4 из 6, исключение Асхат и Малика.
  insert into public.groups (name, budget_amount, budget_currency, draw_at, exchange_at, invite_code, owner_id)
  values ('Офис · до жеребьёвки', 10000, 'KZT', now() + interval '2 days', now() + interval '9 days',
    private.new_invite_code(), v_tomiris)
  returning id into v_group;

  insert into public.members (group_id, user_id, role, joined_at)
  select v_group, h.user_id, case when h.hero = 'tomiris' then 'organizer' else 'participant' end,
    now() - interval '1 day' + (row_number() over ()) * interval '7 minutes'
  from private.demo_heroes() h;
  insert into public.wishlists (member_id) select id from public.members where group_id = v_group;

  for m in
    select mm.id, h.hero from public.members mm join private.demo_heroes() h on h.user_id = mm.user_id
    where mm.group_id = v_group
  loop
    case m.hero
      when 'tomiris' then
        update public.wishlists set do_not_gift = 'Свечи и ароматы, сладкое', sizes = 'S, обувь 37' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, comment, price_text, position) values
          (m.id, 'Плёночный фотоаппарат', 'Подойдёт любой рабочий, можно с барахолки', 'до 10 000 ₸', 0),
          (m.id, 'Книга «Абай жолы»', 'Хорошее издание в твёрдой обложке', null, 1);
      when 'askhat' then
        update public.wishlists set do_not_gift = 'Алкоголь', sizes = 'L' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, url, position) values
          (m.id, 'Термокружка', 'https://example.com/thermo-mug', 0),
          (m.id, 'Настольная игра на двоих', null, 1);
      when 'ilyas' then
        update public.wishlists set sizes = 'XL, перчатки 10' where member_id = m.id;
        insert into public.wishlist_items (member_id, title, comment, position) values
          (m.id, 'Тёплые перчатки для бега', 'Чёрные или тёмно-синие', 0);
      when 'aisulu' then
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
  where mm.group_id = v_group and h.hero in ('askhat', 'malika');
  insert into public.exclusion_sets (group_id) values (v_group) returning id into v_set;
  insert into public.exclusion_set_members (set_id, member_id) select v_set, unnest(v_ids);

  -- 2. После жеребьёвки: пары есть, в каждом чате переписка, половина подарков куплена.
  perform private.seed_demo_drawn('Друзья · пары готовы', now() - interval '2 days', now() + interval '5 days', 0);
  -- 3. День вручения прошёл: подарки вручены, 3 пары из 6 раскрыты.
  perform private.seed_demo_drawn('Семья · день вручения', now() - interval '10 days', now() - interval '1 hour', 3);
end $$;

revoke execute on function private.seed_demo_data() from public, anon, authenticated;

-- Пересев сразу: на проде демо получает новые имена, не дожидаясь ночного сброса.
-- На локальном стенде демо-аккаунтов в auth нет, там пересев делают сами тесты.
do $$
begin
  if exists (select 1 from auth.users where id = 'de000000-0000-4000-8000-000000000001') then
    perform private.seed_demo_data();
  end if;
end $$;
