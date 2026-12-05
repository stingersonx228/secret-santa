-- Демо-группы после жеребьёвки (контракт §5.1): «после жеребьёвки» и «раскрытие».
-- Жеребьёвка настоящая (perform_draw), поэтому пары каждый раз новые.

create function private.seed_demo_drawn(p_name text, p_draw_at timestamptz, p_exchange_at timestamptz, p_reveal int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_aliya constant uuid := 'de000000-0000-4000-8000-000000000001';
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
  values (p_name, 10000, 'KZT', now() + interval '1 day', now() + interval '2 days', private.new_invite_code(), v_aliya)
  returning id into v_group;

  insert into public.members (group_id, user_id, role, joined_at)
  select v_group, h.user_id, case when h.hero = 'aliya' then 'organizer' else 'participant' end,
    p_draw_at - interval '1 day' + (row_number() over ()) * interval '7 minutes'
  from private.demo_heroes() h;

  insert into public.wishlists (member_id, sizes)
  select m.id, case h.hero when 'aliya' then 'S' when 'bekzat' then 'L' when 'erlan' then 'XL' else '' end
  from public.members m join private.demo_heroes() h on h.user_id = m.user_id where m.group_id = v_group;

  insert into public.wishlist_items (member_id, title, comment, position)
  select m.id, w.title, w.comment, 0
  from public.members m
  join private.demo_heroes() h on h.user_id = m.user_id
  join (values
    ('aliya', 'Плёночный фотоаппарат', 'Любой рабочий'),
    ('bekzat', 'Термокружка', null),
    ('dana', 'Акварельные краски', 'Можно детский набор, серьёзно'),
    ('erlan', 'Перчатки для бега', 'Чёрные'),
    ('zhanar', 'Набор для каллиграфии', null),
    ('timur', 'Настольная игра на компанию', 'Не монополия')) w(hero, title, comment) on w.hero = h.hero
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
  v_aliya constant uuid := 'de000000-0000-4000-8000-000000000001';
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

  -- 2. После жеребьёвки: пары есть, в каждом чате переписка, половина подарков куплена.
  perform private.seed_demo_drawn('Демо: после жеребьёвки', now() - interval '2 days', now() + interval '5 days', 0);
  -- 3. День вручения прошёл: подарки вручены, 3 пары из 6 раскрыты.
  perform private.seed_demo_drawn('Демо: раскрытие', now() - interval '10 days', now() - interval '1 hour', 3);
end $$;

revoke execute on function private.seed_demo_data() from public, anon, authenticated;
