-- Сброс демо больше не стирает пробные группы с ботами (найдено живым прогоном 06.12).
-- Демо-аккаунт общий: гость А создаёт песочницу под Томирис, гость Б жмёт «Сбросить демо»,
-- и у А посреди проверки группа исчезает («Вы не участник этой группы»). Песочницы и так
-- удаляет private.purge_sandboxes() через 24 часа.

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

  -- Пересоздаём только группы, которыми владеют демо-герои. Группу живого человека, куда он позвал героя,
  -- сброс больше не удаляет (нашло жюри 06.12).
  -- Пробные группы с ботами не трогаем: демо-аккаунт общий, и сброс одним гостем не должен
  -- стирать песочницу другого посреди проверки. Их убирает purge_sandboxes через 24 часа.
  delete from public.groups g
  where g.owner_id in (select h.user_id from private.demo_heroes() h) and not g.is_sandbox;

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

-- Ограничение «раз в минуту» считаем только по демо-группам: свежая песочница героя не блокирует сброс.
create or replace function public.reset_demo() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform private.err('NOT_AUTHENTICATED'); end if;
  if not private.is_demo_user(auth.uid()) then perform private.err('NOT_FOUND'); end if;
  if exists (select 1 from public.groups g
             where g.owner_id in (select h.user_id from private.demo_heroes() h)
               and not g.is_sandbox
               and g.created_at > now() - interval '60 seconds') then
    perform private.err('RATE_LIMITED');
  end if;
  perform private.seed_demo_data();
end $$;
