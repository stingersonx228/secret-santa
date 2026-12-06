-- Пробная группа с ботами: любой вошедший пользователь (и демо-герой) получает свою закрытую группу
-- с 5 ботами и проходит весь цикл один: вишлисты, исключения, жеребьёвка, чат, раскрытие.
-- Анонимность не меняется: RLS прежние, посетитель видит только свою пару, боты живут только в своей песочнице.
-- Боты — строки auth.users без пароля и без auth.identities, войти под ними нельзя.

-- ---------------------------------------------------------------- схема

alter table public.groups add column is_sandbox boolean not null default false;
create index groups_sandbox_created_idx on public.groups (created_at) where is_sandbox;
create index groups_sandbox_owner_idx on public.groups (owner_id, created_at) where is_sandbox;

create table private.bot_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  favorite_color text not null default ''
);
create index bot_users_group_idx on private.bot_users (group_id);
alter table private.bot_users enable row level security;
revoke all on private.bot_users from public, anon, authenticated;

-- ---------------------------------------------------------------- персонажи ботов

create function private.sandbox_bots()
returns table (idx int, display_name text, sizes text, do_not_gift text, favorite_color text, items jsonb)
language sql immutable set search_path = '' as $$
  values
    (1, 'Айгерим', 'S, обувь 37', 'Сладкое и ароматические свечи', 'бирюзовый',
      '[{"title":"Плед с казахским орнаментом","comment":"Мягкий, для вечеров с книгой","price":"до 10 000 ₸"},
        {"title":"Набор алматинского чая","comment":null,"price":null},
        {"title":"Блокнот в твёрдой обложке","comment":"Лучше в клетку","price":null}]'::jsonb),
    (2, 'Данияр', 'L, обувь 43', 'Алкоголь', 'тёмно-синий',
      '[{"title":"Термокружка","comment":"Чтобы влезала в подстаканник машины","price":"5 000–8 000 ₸"},
        {"title":"Настольная игра на компанию","comment":null,"price":null},
        {"title":"Тёплые шерстяные носки","comment":null,"price":null}]'::jsonb),
    (3, 'Жанна', 'M, кольцо 17', 'Косметику: у меня аллергия', 'бордовый',
      '[{"title":"Комнатное растение в горшке","comment":"Неприхотливое, я часто в разъездах","price":null},
        {"title":"Пазл на 1000 деталей","comment":"Пейзаж или карта","price":"до 7 000 ₸"}]'::jsonb),
    (4, 'Ерлан', 'XL, перчатки 10', 'Футболки с надписями', 'чёрный',
      '[{"title":"Перчатки для бега","comment":"Чёрные или тёмно-синие","price":null},
        {"title":"Налобный фонарик","comment":null,"price":"до 6 000 ₸"},
        {"title":"Книга о путешествиях","comment":"Можно на казахском","price":null}]'::jsonb),
    (5, 'Сауле', 'S, шарф без шерсти', 'Духи и ароматы', 'жёлтый',
      '[{"title":"Набор для каллиграфии","comment":null,"price":"5 000–8 000 ₸"},
        {"title":"Керамическая кружка ручной работы","comment":"Большая, от 400 мл","price":null}]'::jsonb)
$$;

-- ---------------------------------------------------------------- создание песочницы

create function public.create_sandbox() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.require_auth();
  v_group uuid;
  v_member uuid;
  v_bot uuid;
  v_bot_member uuid;
  v_pair uuid[] := '{}';
  v_set uuid;
  v_full_auth boolean;
  b record;
  it record;
begin
  -- Двойной клик и параллельные запросы одного пользователя идут друг за другом.
  perform pg_advisory_xact_lock(hashtextextended('create_sandbox:' || v_uid::text, 0));

  select g.id into v_group from public.groups g
  where g.owner_id = v_uid and g.is_sandbox and g.created_at > now() - interval '60 seconds'
  order by g.created_at desc limit 1;
  if v_group is not null then return v_group; end if;

  if (select count(*) from public.groups g
      where g.owner_id = v_uid and g.is_sandbox and g.created_at > now() - interval '1 hour') >= 5 then
    perform private.err('RATE_LIMITED', 'user');
  end if;
  if (select count(*) from public.groups g where g.is_sandbox and g.created_at > now() - interval '1 hour') >= 300 then
    perform private.err('RATE_LIMITED', 'global');
  end if;

  -- Имя гостя, чтобы не уводить на онбординг.
  insert into public.profiles (id, display_name) values (v_uid, 'Гость') on conflict (id) do nothing;
  update public.profiles set display_name = 'Гость' where id = v_uid and btrim(display_name) = '';

  insert into public.groups (name, budget_amount, budget_currency, draw_at, exchange_at, invite_code, owner_id, is_sandbox)
  values ('Пробная группа', 10000, 'KZT', now() + interval '2 days', now() + interval '5 days',
    private.new_invite_code(), v_uid, true)
  returning id into v_group;
  insert into public.members (group_id, user_id, role) values (v_group, v_uid, 'organizer') returning id into v_member;
  insert into public.wishlists (member_id) values (v_member);

  -- На проде у auth.users полная схема GoTrue, на локальном стенде только базовые колонки.
  v_full_auth := exists (select 1 from information_schema.columns
    where table_schema = 'auth' and table_name = 'users' and column_name = 'instance_id');

  for b in select * from private.sandbox_bots() order by idx loop
    v_bot := gen_random_uuid();
    if v_full_auth then
      execute $q$
        insert into auth.users (
          instance_id, id, aud, role, email, email_confirmed_at, banned_until,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
          confirmation_token, recovery_token, email_change_token_new, email_change
        ) values (
          '00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, now(), now() + interval '100 years',
          '{"provider":"email","providers":[],"sandbox_bot":true}'::jsonb, $3, now(), now(), '', '', '', ''
        )$q$
      using v_bot, 'bot-' || v_bot || '@bot.demo.santa.test',
        jsonb_build_object('display_name', b.display_name, 'locale', 'ru');
    else
      insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data)
      values (v_bot, 'bot-' || v_bot || '@bot.demo.santa.test',
        jsonb_build_object('display_name', b.display_name, 'locale', 'ru'), '{"sandbox_bot":true}'::jsonb);
    end if;
    -- Профиль обычно создаёт handle_new_user; на случай другого порядка триггеров — явно.
    insert into public.profiles (id, display_name, locale) values (v_bot, b.display_name, 'ru')
    on conflict (id) do update set display_name = excluded.display_name;
    insert into private.bot_users (user_id, group_id, favorite_color) values (v_bot, v_group, b.favorite_color);

    insert into public.members (group_id, user_id, role, joined_at)
    values (v_group, v_bot, 'participant', now() + b.idx * interval '1 millisecond')
    returning id into v_bot_member;
    insert into public.wishlists (member_id, do_not_gift, sizes) values (v_bot_member, b.do_not_gift, b.sizes);
    for it in select x.value, x.ordinality from jsonb_array_elements(b.items) with ordinality x loop
      insert into public.wishlist_items (member_id, title, comment, price_text, position)
      values (v_bot_member, it.value ->> 'title', it.value ->> 'comment', it.value ->> 'price', it.ordinality::int - 1);
    end loop;
    if b.idx in (2, 3) then v_pair := v_pair || v_bot_member; end if;
  end loop;

  -- Данияр и Жанна — пара, друг другу не дарят.
  insert into public.exclusion_sets (group_id) values (v_group) returning id into v_set;
  insert into public.exclusion_set_members (set_id, member_id) select v_set, unnest(v_pair);

  return v_group;
end $$;

-- ---------------------------------------------------------------- в песочницу никто не вступает

-- В песочницу вступают только её владелец и её боты.
create function private.sandbox_members_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  select g.owner_id into v_owner from public.groups g where g.id = new.group_id and g.is_sandbox;
  if found and new.user_id is distinct from v_owner
     and not exists (select 1 from private.bot_users b where b.user_id = new.user_id and b.group_id = new.group_id) then
    perform private.err('JOIN_CLOSED');
  end if;
  return new;
end $$;

create trigger members_sandbox_guard before insert on public.members
for each row execute function private.sandbox_members_guard();

-- Ботам уведомления и письма не нужны.
create function private.skip_bot_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.bot_users b where b.user_id = new.user_id) then return null; end if;
  return new;
end $$;

create trigger notifications_skip_bots before insert on public.notifications
for each row execute function private.skip_bot_notifications();

-- ---------------------------------------------------------------- бот-получатель отвечает Санте

create function private.sandbox_bot_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_bot private.bot_users;
  v_sizes text;
  v_dng text;
  v_first text;
  v_locale text;
  v_text text;
  v_body text := lower(new.body);
begin
  select b.* into v_bot
  from public.chats c
  join public.members m on m.id = c.receiver_member_id
  join private.bot_users b on b.user_id = m.user_id and b.group_id = c.group_id
  where c.id = new.chat_id;
  if not found then return null; end if;

  if (select count(*) from public.messages x where x.chat_id = new.chat_id and x.author_role = 'recipient') >= 6 then
    return null;
  end if;

  select w.sizes, w.do_not_gift into v_sizes, v_dng
  from public.wishlists w join public.members m on m.id = w.member_id
  where m.user_id = v_bot.user_id and m.group_id = v_bot.group_id;
  select i.title into v_first
  from public.wishlist_items i join public.members m on m.id = i.member_id
  where m.user_id = v_bot.user_id and m.group_id = v_bot.group_id
  order by i.position, i.created_at limit 1;
  select p.locale into v_locale
  from public.assignments a join public.members m on m.id = a.giver_member_id
  join public.profiles p on p.id = m.user_id
  where a.chat_id = new.chat_id and a.status = 'active';

  if v_body ~ '(размер|size|өлшем)' then
    v_text := case v_locale
      when 'en' then 'My sizes: ' || coalesce(nullif(v_sizes, ''), 'anything fits') || '. Thanks for asking!'
      when 'kk' then 'Менің өлшемім: ' || coalesce(nullif(v_sizes, ''), 'кез келгені') || '. Сұрағаныңа рахмет!'
      else 'Мой размер: ' || coalesce(nullif(v_sizes, ''), 'подойдёт любой') || '. Спасибо, что спрашиваешь!' end;
  elsif v_body ~ '(цвет|colou?r|түс)' then
    v_text := case v_locale
      when 'en' then 'My favourite colour is ' || v_bot.favorite_color || ' (sorry, I only know it in Russian).'
      when 'kk' then 'Сүйікті түсім: ' || v_bot.favorite_color || '.'
      else 'Больше всего люблю ' || v_bot.favorite_color || ' цвет.' end;
  elsif v_body ~ '(не дари|нельзя|аллерг|allerg|don.?t)' then
    v_text := case v_locale
      when 'en' then 'Please avoid: ' || coalesce(nullif(v_dng, ''), 'nothing really') || '.'
      when 'kk' then 'Тек мынаны сыйлама: ' || coalesce(nullif(v_dng, ''), 'бәрі жарайды') || '.'
      else 'Только не дари: ' || coalesce(nullif(v_dng, ''), 'тут всё можно') || '.' end;
  elsif v_body ~ '(хочешь|хотел|подар|want|wish|gift|қалайсың|сыйлық)' then
    v_text := case v_locale
      when 'en' then 'Most of all I dream of: «' || coalesce(v_first, 'a surprise') || '». But any gift from the heart will make me happy!'
      when 'kk' then 'Ең көп армандайтыным: «' || coalesce(v_first, 'тосын сый') || '». Бірақ шын жүректен берілген кез келген сыйлық қуантады!'
      else 'Больше всего мечтаю: «' || coalesce(v_first, 'сюрприз') || '». Но любой подарок от души порадует!' end;
  elsif v_body ~ '(спасибо|рахмет|thank)' then
    v_text := case v_locale
      when 'en' then 'Thank you! Can''t wait for the holiday.'
      when 'kk' then 'Саған да рахмет! Мерекені асыға күтемін.'
      else 'Тебе спасибо! Жду праздника.' end;
  elsif v_body ~ '(привет|здравствуй|салем|сәлем|hello|hi)' then
    v_text := case v_locale
      when 'en' then 'Hi, Santa! So nice of you to write. Ask me about my size, favourite colour or what I want.'
      when 'kk' then 'Сәлем, Санта! Жазғаның қандай жақсы. Өлшемімді, сүйікті түсімді немесе не қалайтынымды сұра.'
      else 'Привет, Санта! Как здорово, что ты пишешь. Спроси про размер, любимый цвет или что я хочу.' end;
  else
    v_text := case v_locale
      when 'en' then 'Good question! Hint: my wishlist has the most important things. You can also ask about my size or favourite colour.'
      when 'kk' then 'Қызық сұрақ! Кеңес: тілектер тізімімде ең керектісі бар. Өлшемімді не сүйікті түсімді сұрай аласың.'
      else 'Интересный вопрос! Подсказка: загляни в мой вишлист, там самое нужное. Ещё можно спросить про размер или любимый цвет.' end;
  end if;

  -- На секунду позже: в чате ответ всегда идёт после вопроса.
  insert into public.messages (chat_id, author_role, body, client_id, created_at)
  values (new.chat_id, 'recipient', left(btrim(v_text), 2000), gen_random_uuid(), clock_timestamp() + interval '1 second');
  return null;
end $$;

create trigger messages_sandbox_bot_reply after insert on public.messages
for each row when (new.author_role = 'santa') execute function private.sandbox_bot_reply();

-- После жеребьёвки Санта-бот сам здоровается с посетителем.
create function private.sandbox_after_draw() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_locale text;
begin
  select p.locale into v_locale from public.profiles p where p.id = new.owner_id;
  insert into public.messages (chat_id, author_role, body, client_id)
  select c.id, 'santa',
    case v_locale
      when 'en' then 'Hi! I am your Secret Santa in this trial group. Tell me what you would like, and do fill in your wishlist!'
      when 'kk' then 'Сәлем! Мен осы сынақ тобындағы Құпия Сантаңмын. Не қалайтыныңды айт, тілектер тізімін де толтыр!'
      else 'Привет! Я твой Тайный Санта в этой пробной группе. Расскажи, что тебе подарить, и заполни вишлист!' end,
    gen_random_uuid()
  from public.chats c join public.members m on m.id = c.receiver_member_id
  where c.group_id = new.id and m.user_id = new.owner_id
    and exists (select 1 from public.assignments a join public.members g on g.id = a.giver_member_id
                join private.bot_users b on b.user_id = g.user_id
                where a.chat_id = c.id and a.status = 'active');
  return null;
end $$;

create trigger groups_sandbox_after_draw after update of status on public.groups
for each row when (new.is_sandbox and new.status = 'drawn' and old.status = 'open')
execute function private.sandbox_after_draw();

-- ---------------------------------------------------------------- перемотка ко дню вручения

create function public.sandbox_skip_to_exchange(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_g public.groups;
begin
  perform private.require_auth();
  if not private.is_organizer(p_group_id) then perform private.err('NOT_ORGANIZER'); end if;
  select * into v_g from public.groups g where g.id = p_group_id for update;
  if not v_g.is_sandbox then perform private.err('NOT_FOUND'); end if;
  if v_g.status <> 'drawn' then perform private.err('VALIDATION_FAILED', 'status'); end if;

  update public.groups set draw_at = now() - interval '3 days', exchange_at = now() - interval '1 minute'
  where id = p_group_id;
  -- Боты-дарители купили подарки и раскрылись, боты-получатели от ботов подарки получили.
  update public.assignments a
  set bought_at = coalesce(a.bought_at, now()), revealed_at = coalesce(a.revealed_at, now())
  from public.members g join private.bot_users b on b.user_id = g.user_id
  where a.group_id = p_group_id and a.status = 'active' and g.id = a.giver_member_id;
  update public.assignments a
  set received_at = coalesce(a.received_at, now())
  from public.members r join private.bot_users b on b.user_id = r.user_id
  where a.group_id = p_group_id and a.status = 'active' and r.id = a.receiver_member_id
    and exists (select 1 from public.members g join private.bot_users gb on gb.user_id = g.user_id where g.id = a.giver_member_id);
end $$;

-- ---------------------------------------------------------------- уборка

create function private.purge_sandboxes() returns int
language plpgsql security definer set search_path = '' as $$
declare v_groups int;
begin
  delete from public.groups g where g.is_sandbox and g.created_at < now() - interval '24 hours';
  get diagnostics v_groups = row_count;
  delete from auth.users u
  where u.email like 'bot-%@bot.demo.santa.test'
    and not exists (select 1 from public.members m where m.user_id = u.id);
  return v_groups;
end $$;

do $$
begin
  -- Через execute: на локальном стенде pg_cron нет, статическая ссылка на cron.* не прошла бы разбор.
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('sandbox-purge', '17 * * * *', 'select private.purge_sandboxes()')$q$;
  end if;
end $$;

-- ---------------------------------------------------------------- права

revoke execute on function private.sandbox_bots(), private.sandbox_members_guard(), private.skip_bot_notifications(),
  private.sandbox_bot_reply(), private.sandbox_after_draw(), private.purge_sandboxes()
  from public, anon, authenticated;
revoke execute on function public.create_sandbox(), public.sandbox_skip_to_exchange(uuid) from public, anon;
grant execute on function public.create_sandbox(), public.sandbox_skip_to_exchange(uuid) to authenticated;
