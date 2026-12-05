-- Профиль: имя хранится обрезанным (пустое только до онбординга), аватар только http(s).
-- Демо: пересев удаляет все группы, где есть демо-герой, даже переименованные или переданные.

update public.profiles set display_name = btrim(display_name) where display_name <> btrim(display_name);
update public.profiles set avatar_url = null where avatar_url is not null and avatar_url !~* '^https?://';

alter table public.profiles
  add constraint profiles_display_name_trimmed check (display_name = btrim(display_name)),
  add constraint profiles_avatar_url_http check (avatar_url is null or avatar_url ~* '^https?://');

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (id, display_name, locale)
  values (
    new.id,
    btrim(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 50)),
    case when v_locale in ('ru', 'kk', 'en') then v_locale else 'ru' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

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
end $$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;
revoke execute on function private.seed_demo_data() from public, anon, authenticated;
