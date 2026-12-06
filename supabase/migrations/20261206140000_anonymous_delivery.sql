-- Бонус ТЗ «анонимная доставка» без домашних адресов.
-- Получатель указывает пункт выдачи или постамат (не дом и не имя). Пункт видит только его Санта, через RPC.
-- Санта оформляет доставку на себя и передаёт через приложение службу, трек-номер и код получения.
-- Получатель видит отправку, но не видит, кто отправил. Санта узнаёт только адрес пункта.
--
-- Анонимность: в таблицах нет прямого доступа ни у кого (RLS без политик, гранты отозваны), всё через RPC.
-- get_recipient_delivery не отдаёт ни одного id человека, поэтому работает и в «Двойной тайне».
-- Данные живут недолго: удаляются, когда участник уходит, пара закрывается, и через 7 дней после дня вручения.

-- ---------------------------------------------------------------- схема

create table public.delivery_points (
  member_id uuid primary key references public.members (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  point text not null check (char_length(point) between 3 and 300),
  updated_at timestamptz not null default now()
);
create index delivery_points_group_idx on public.delivery_points (group_id);

create table public.shipments (
  chat_id uuid primary key references public.chats (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  service text not null default '' check (char_length(service) <= 60),
  tracking text not null default '' check (char_length(tracking) <= 80),
  pickup_code text not null default '' check (char_length(pickup_code) <= 40),
  sent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shipments_group_idx on public.shipments (group_id);

alter table public.delivery_points enable row level security;
alter table public.shipments enable row level security;
revoke all on public.delivery_points, public.shipments from public, anon, authenticated;

-- ---------------------------------------------------------------- тексты уведомлений

alter function private.notification_text(text, text) rename to notification_text_base;

create function private.notification_text(p_kind text, p_locale text, out title text, out body text)
language sql immutable set search_path = '' as $$
  select coalesce(d.title, b.title), coalesce(d.body, b.body)
  from (select 1) one
  left join (values
    ('delivery_point_set', 'ru', 'Получатель указал пункт выдачи', 'В группе «{group}» ваш получатель указал, куда доставить подарок. Адрес пункта — на странице «Кому я дарю».'),
    ('delivery_point_set', 'en', 'Your giftee chose a pickup point', 'Your giftee in “{group}” told you where to deliver the gift. The pickup point is on the “My giftee” page.'),
    ('delivery_point_set', 'kk', 'Сыйлық алушы беру пунктін көрсетті', '«{group}» тобында сыйлық алушыңыз сыйлықты қайда жеткізу керегін көрсетті. Пункт мекенжайы «Кімге сыйлаймын» бетінде.'),
    ('gift_shipped', 'ru', 'Тайный Санта отправил подарок', 'В группе «{group}» Тайный Санта отправил вам подарок. Трек-номер и код получения — на странице «Мой Санта».'),
    ('gift_shipped', 'en', 'Your Secret Santa sent a gift', 'Your Secret Santa in “{group}” sent you a gift. The tracking number and pickup code are on the “My Santa” page.'),
    ('gift_shipped', 'kk', 'Құпия Санта сыйлық жіберді', '«{group}» тобында Құпия Санта сізге сыйлық жіберді. Трек-нөмір мен алу коды «Менің Сантам» бетінде.')
  ) d(kind, locale, title, body)
    on d.kind = p_kind and d.locale = case when p_locale in ('ru', 'en', 'kk') then p_locale else 'ru' end
  left join lateral private.notification_text_base(p_kind, p_locale) b on d.kind is null
$$;

-- ---------------------------------------------------------------- помощники

-- Моя активная пара как получателя в этой группе.
create function private.incoming_assignment(p_group_id uuid) returns public.assignments
language sql stable security definer set search_path = '' as $$
  select a.* from public.assignments a
  where a.group_id = p_group_id and a.status = 'active' and a.receiver_member_id = private.my_member_id(p_group_id)
$$;

-- Моя активная пара как дарителя в этой группе.
create function private.outgoing_assignment(p_group_id uuid) returns public.assignments
language sql stable security definer set search_path = '' as $$
  select a.* from public.assignments a
  where a.group_id = p_group_id and a.status = 'active' and a.giver_member_id = private.my_member_id(p_group_id)
$$;

-- Бот-Санта в пробной группе «отправляет» подарок сразу, как только получатель указал пункт.
create function private.sandbox_bot_ship(p_group_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in
    select a.id, a.chat_id, rm.user_id receiver_user
    from public.assignments a
    join public.groups g on g.id = a.group_id and g.is_sandbox
    join public.members giver on giver.id = a.giver_member_id
    join private.bot_users b on b.user_id = giver.user_id
    join public.members rm on rm.id = a.receiver_member_id
    where a.group_id = p_group_id and a.status = 'active'
      and exists (select 1 from public.delivery_points p where p.member_id = a.receiver_member_id)
      and not exists (select 1 from public.shipments s where s.chat_id = a.chat_id)
  loop
    insert into public.shipments (chat_id, group_id, service, tracking, pickup_code)
    values (r.chat_id, p_group_id, 'Kaspi Доставка', 'DEMO-' || upper(substr(md5(r.chat_id::text), 1, 8)),
      lpad((abs(hashtext(r.chat_id::text)) % 1000000)::text, 6, '0'));
    update public.assignments set bought_at = coalesce(bought_at, now()) where id = r.id;
    -- Ботам уведомления отсекает skip_bot_notifications, посетитель своё получит.
    perform private.notify(r.receiver_user, p_group_id, 'gift_shipped', 'shipped:' || r.chat_id || ':demo',
      '/groups/' || p_group_id || '/santa');
  end loop;
end $$;

-- ---------------------------------------------------------------- RPC получателя

create function public.get_my_delivery_point(p_group_id uuid)
returns table (point text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;
  return query select p.point, p.updated_at from public.delivery_points p where p.member_id = v_me;
end $$;

-- Пустая строка или null убирают пункт.
create function public.set_my_delivery_point(p_group_id uuid, p_point text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid;
  v_point text := btrim(coalesce(p_point, ''));
  v_old text;
  v_in public.assignments;
  v_santa uuid;
begin
  perform private.require_auth();
  v_me := private.my_member_id(p_group_id);
  if v_me is null then perform private.err('NOT_MEMBER'); end if;

  if v_point = '' then
    delete from public.delivery_points where member_id = v_me;
    return;
  end if;
  if char_length(v_point) not between 3 and 300 then perform private.err('VALIDATION_FAILED', 'point'); end if;

  select p.point into v_old from public.delivery_points p where p.member_id = v_me;
  insert into public.delivery_points (member_id, group_id, point) values (v_me, p_group_id, v_point)
  on conflict (member_id) do update set point = excluded.point, updated_at = now();
  if v_old is not distinct from v_point then return; end if;

  -- Санте одно уведомление на каждый новый адрес. В уведомлении нет ни имени, ни id получателя.
  v_in := private.incoming_assignment(p_group_id);
  if v_in.id is not null then
    select m.user_id into v_santa from public.members m where m.id = v_in.giver_member_id;
    perform private.notify(v_santa, p_group_id, 'delivery_point_set',
      'delivery_point:' || v_in.id || ':' || md5(v_point), '/groups/' || p_group_id || '/gift');
    perform private.sandbox_bot_ship(p_group_id);
  end if;
end $$;

-- Что отправил мне мой Санта. Ни одного id или имени дарителя.
create function public.get_incoming_shipment(p_group_id uuid)
returns table (service text, tracking text, pickup_code text, sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_in public.assignments;
begin
  perform private.require_auth();
  if private.my_member_id(p_group_id) is null then perform private.err('NOT_MEMBER'); end if;
  v_in := private.incoming_assignment(p_group_id);
  if v_in.id is null then return; end if;
  return query select s.service, s.tracking, s.pickup_code, s.sent_at from public.shipments s where s.chat_id = v_in.chat_id;
end $$;

-- ---------------------------------------------------------------- RPC дарителя

-- Пункт моего получателя и моя отправка. Без id людей, поэтому годится и для скрытого режима.
create function public.get_recipient_delivery(p_group_id uuid)
returns table (point text, point_updated_at timestamptz, service text, tracking text, pickup_code text, sent_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_out public.assignments;
begin
  perform private.require_auth();
  if private.my_member_id(p_group_id) is null then perform private.err('NOT_MEMBER'); end if;
  v_out := private.outgoing_assignment(p_group_id);
  if v_out.id is null then perform private.err('NO_ASSIGNMENT'); end if;
  return query
  select p.point, p.updated_at, s.service, s.tracking, s.pickup_code, s.sent_at
  from (select 1) one
  left join public.delivery_points p on p.member_id = v_out.receiver_member_id
  left join public.shipments s on s.chat_id = v_out.chat_id;
end $$;

-- Отметить отправку. Нужен трек-номер или код получения. Все поля пустые — отправка отменяется.
create function public.set_shipment(p_group_id uuid, p_service text, p_tracking text, p_pickup_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_out public.assignments;
  v_service text := btrim(coalesce(p_service, ''));
  v_tracking text := btrim(coalesce(p_tracking, ''));
  v_code text := btrim(coalesce(p_pickup_code, ''));
  v_receiver uuid;
begin
  perform private.require_auth();
  if private.my_member_id(p_group_id) is null then perform private.err('NOT_MEMBER'); end if;
  v_out := private.outgoing_assignment(p_group_id);
  if v_out.id is null then perform private.err('NO_ASSIGNMENT'); end if;

  if v_service = '' and v_tracking = '' and v_code = '' then
    delete from public.shipments where chat_id = v_out.chat_id;
    return;
  end if;
  if v_tracking = '' and v_code = '' then perform private.err('VALIDATION_FAILED', 'tracking'); end if;
  if char_length(v_service) > 60 then perform private.err('VALIDATION_FAILED', 'service'); end if;
  if char_length(v_tracking) > 80 then perform private.err('VALIDATION_FAILED', 'tracking'); end if;
  if char_length(v_code) > 40 then perform private.err('VALIDATION_FAILED', 'pickup_code'); end if;

  insert into public.shipments (chat_id, group_id, service, tracking, pickup_code)
  values (v_out.chat_id, p_group_id, v_service, v_tracking, v_code)
  on conflict (chat_id) do update
    set service = excluded.service, tracking = excluded.tracking, pickup_code = excluded.pickup_code, updated_at = now();
  -- Отправил — значит купил.
  update public.assignments set bought_at = coalesce(bought_at, now()) where id = v_out.id;

  select m.user_id into v_receiver from public.members m where m.id = v_out.receiver_member_id;
  perform private.notify(v_receiver, p_group_id, 'gift_shipped',
    'shipped:' || v_out.chat_id || ':' || md5(v_service || '|' || v_tracking || '|' || v_code),
    '/groups/' || p_group_id || '/santa');
end $$;

-- ---------------------------------------------------------------- уборка

-- Ушёл из группы (или удалил аккаунт) — его пункт удаляется сразу.
create function private.drop_delivery_point_on_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.delivery_points where member_id = new.id;
  return null;
end $$;
create trigger members_drop_delivery_point after update of status, user_id on public.members
for each row when (new.status <> 'active' or new.user_id is null)
execute function private.drop_delivery_point_on_leave();

-- Пара закрылась — отправка по ней больше никому не нужна.
create function private.drop_shipment_on_close() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shipments where chat_id = new.chat_id;
  return null;
end $$;
create trigger assignments_drop_shipment after update of status on public.assignments
for each row when (new.status <> 'active')
execute function private.drop_shipment_on_close();

-- Через 7 дней после дня вручения адреса и треки не хранятся.
create function private.purge_deliveries() returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  delete from public.delivery_points p using public.groups g
  where g.id = p.group_id and g.exchange_at < now() - interval '7 days';
  get diagnostics v_n = row_count;
  delete from public.shipments s using public.groups g
  where g.id = s.group_id and g.exchange_at < now() - interval '7 days';
  return v_n;
end $$;

-- ---------------------------------------------------------------- пробная группа

-- Боты сразу с пунктами выдачи: посетитель-Санта видит, как это выглядит.
create function private.sandbox_bot_delivery_point() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not exists (select 1 from private.bot_users b where b.user_id = new.user_id) then return null; end if;
  select p.display_name into v_name from public.profiles p where p.id = new.user_id;
  insert into public.delivery_points (member_id, group_id, point)
  values (new.id, new.group_id, case v_name
    when 'Айгерим' then 'Постамат Kaspi, Алматы, ТРЦ MEGA Alma-Ata, 1 этаж у входа №2'
    when 'Данияр' then 'Пункт выдачи Wildberries, Астана, пр. Мангилик Ел, 55'
    when 'Жанна' then 'Казпочта, Алматы, отделение 050000, до востребования'
    when 'Ерлан' then 'Постамат Kaspi, Астана, ТРЦ Keruen, парковка −1'
    else 'Пункт выдачи Ozon, Шымкент, ул. Тауке хана, 12' end)
  on conflict (member_id) do nothing;
  return null;
end $$;
create trigger members_sandbox_bot_delivery_point after insert on public.members
for each row execute function private.sandbox_bot_delivery_point();

-- Посетитель указал пункт до жеребьёвки — бот-Санта отправит сразу после неё.
create function private.sandbox_ship_after_draw() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.sandbox_bot_ship(new.id);
  return null;
end $$;
create trigger groups_sandbox_ship_after_draw after update of status on public.groups
for each row when (new.is_sandbox and new.status = 'drawn' and old.status = 'open')
execute function private.sandbox_ship_after_draw();

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.schedule('purge-deliveries', '41 3 * * *', 'select private.purge_deliveries()')$q$;
  end if;
end $$;

-- ---------------------------------------------------------------- права

revoke execute on function private.notification_text(text, text), private.notification_text_base(text, text),
  private.incoming_assignment(uuid), private.outgoing_assignment(uuid), private.sandbox_bot_ship(uuid),
  private.drop_delivery_point_on_leave(), private.drop_shipment_on_close(), private.purge_deliveries(),
  private.sandbox_bot_delivery_point(), private.sandbox_ship_after_draw()
  from public, anon, authenticated;
revoke execute on function public.get_my_delivery_point(uuid), public.set_my_delivery_point(uuid, text),
  public.get_incoming_shipment(uuid), public.get_recipient_delivery(uuid), public.set_shipment(uuid, text, text, text)
  from public, anon;
grant execute on function public.get_my_delivery_point(uuid), public.set_my_delivery_point(uuid, text),
  public.get_incoming_shipment(uuid), public.get_recipient_delivery(uuid), public.set_shipment(uuid, text, text, text)
  to authenticated;
