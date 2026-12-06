-- Бонус 3 (SPEC §5.3): благодарность Санте с фото. Получатель пишет своему Санте через chat_id,
-- как в чате: получатель не узнаёт дарителя, даритель видит только благодарность своего получателя.
-- Фото лежит в приватном бакете thanks по пути {uid получателя}/{chat_id}.jpg и отдаётся по подписанной ссылке.

create table public.thanks (
  chat_id uuid primary key references public.chats (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  photo_path text check (photo_path is null or photo_path ~ ('^[0-9a-f-]{36}/' || chat_id::text || '\.jpg$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.thanks enable row level security;
revoke all on public.thanks from anon, authenticated;
grant select on public.thanks to authenticated;
-- Видят только две стороны чата: получатель (автор) и его действующий Санта.
create policy thanks_read on public.thanks for select to authenticated
  using (private.chat_role(chat_id) is not null);
create trigger thanks_touch before update on public.thanks for each row execute function private.touch_updated_at();

create or replace function private.notification_text(p_kind text, p_locale text, out title text, out body text)
language sql immutable set search_path = '' as $$
  select t.title, t.body from (values
    ('draw_done', 'ru', 'Жеребьёвка проведена', 'В группе «{group}» прошла жеребьёвка. Узнайте, кому вы дарите подарок.'),
    ('draw_done', 'en', 'The draw is done', 'The draw in “{group}” is done. See who you are giving a gift to.'),
    ('draw_done', 'kk', 'Жеребе тартылды', '«{group}» тобында жеребе тартылды. Кімге сыйлық беретініңізді біліңіз.'),
    ('draw_failed', 'ru', 'Жеребьёвка не состоялась', 'Автоматическая жеребьёвка в группе «{group}» невозможна с текущими исключениями. Уберите часть исключений и запустите её снова.'),
    ('draw_failed', 'en', 'The draw could not run', 'The automatic draw in “{group}” is impossible with the current exclusions. Remove some of them and run it again.'),
    ('draw_failed', 'kk', 'Жеребе тартылмады', '«{group}» тобында қазіргі шектеулермен автоматты жеребе мүмкін емес. Кейбір шектеулерді алып тастап, қайта іске қосыңыз.'),
    ('message_to_recipient', 'ru', 'Тайный Санта написал вам', 'Новое сообщение в группе «{group}».'),
    ('message_to_recipient', 'en', 'Your Secret Santa wrote to you', 'New message in “{group}”.'),
    ('message_to_recipient', 'kk', 'Құпия Санта сізге жазды', '«{group}» тобында жаңа хабарлама.'),
    ('message_to_santa', 'ru', 'Новое сообщение от получателя', 'Новое сообщение в группе «{group}».'),
    ('message_to_santa', 'en', 'New message from your giftee', 'New message in “{group}”.'),
    ('message_to_santa', 'kk', 'Сыйлық алушыдан жаңа хабарлама', '«{group}» тобында жаңа хабарлама.'),
    ('recipient_left', 'ru', 'Ваш получатель покинул группу', 'В группе «{group}» ваш получатель удалил аккаунт. Подарок ему больше не нужен.'),
    ('recipient_left', 'en', 'Your giftee left the group', 'Your giftee in “{group}” deleted their account. You no longer need a gift for them.'),
    ('recipient_left', 'kk', 'Сыйлық алушыңыз топтан шықты', '«{group}» тобында сыйлық алушыңыз аккаунтын жойды. Оған сыйлық енді қажет емес.'),
    ('new_recipient', 'ru', 'У вас новый получатель', 'В группе «{group}» участник вышел, и теперь вы дарите подарок другому человеку. Загляните в приложение.'),
    ('new_recipient', 'en', 'You have a new giftee', 'Someone left “{group}”, so you now give a gift to another person. Open the app to see who.'),
    ('new_recipient', 'kk', 'Сізде жаңа сыйлық алушы бар', '«{group}» тобынан біреу шықты, енді сіз басқа адамға сыйлық бересіз. Қосымшаны ашып қараңыз.'),
    ('exchange_soon_3d', 'ru', 'До вручения 3 дня', 'Обмен подарками в группе «{group}» через 3 дня.'),
    ('exchange_soon_3d', 'en', '3 days until the gift exchange', 'The gift exchange in “{group}” is in 3 days.'),
    ('exchange_soon_3d', 'kk', 'Сыйлық алмасуға 3 күн қалды', '«{group}» тобында сыйлық алмасуға 3 күн қалды.'),
    ('exchange_soon_1d', 'ru', 'Вручение завтра', 'Обмен подарками в группе «{group}» уже завтра. Не забудьте подарок!'),
    ('exchange_soon_1d', 'en', 'Gift exchange is tomorrow', 'The gift exchange in “{group}” is tomorrow. Don''t forget your gift!'),
    ('exchange_soon_1d', 'kk', 'Сыйлық алмасу ертең', '«{group}» тобында сыйлық алмасу ертең. Сыйлықты ұмытпаңыз!'),
    ('thanks_received', 'ru', 'Вас поблагодарили', 'Получатель из группы «{group}» прислал благодарность за подарок. Загляните в приложение.'),
    ('thanks_received', 'en', 'You got a thank-you', 'Your giftee in “{group}” sent a thank-you for the gift. Open the app to see it.'),
    ('thanks_received', 'kk', 'Сізге алғыс айтты', '«{group}» тобындағы сыйлық алушыңыз сыйлық үшін алғыс жіберді. Қосымшаны ашып көріңіз.')
  ) t(kind, locale, title, body)
  where t.kind = p_kind and t.locale = case when p_locale in ('ru', 'en', 'kk') then p_locale else 'ru' end
$$;

-- Отправить или поправить благодарность. Только получатель этого чата, только после жеребьёвки и пока Санта на месте.
create function public.send_thanks(p_chat_id uuid, p_body text, p_photo_path text default null)
returns public.thanks
language plpgsql security definer set search_path = '' as $$
declare
  v_chat public.chats;
  v_santa uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_row public.thanks;
begin
  if auth.uid() is null then perform private.err('NOT_AUTHENTICATED'); end if;
  if private.chat_role(p_chat_id) is distinct from 'recipient' then perform private.err('NOT_FOUND'); end if;
  if char_length(v_body) not between 1 and 500 then perform private.err('VALIDATION_FAILED', 'body'); end if;
  if p_photo_path is not null and p_photo_path <> auth.uid()::text || '/' || p_chat_id::text || '.jpg' then
    perform private.err('VALIDATION_FAILED', 'photo_path');
  end if;

  select * into v_chat from public.chats where id = p_chat_id;
  select m.user_id into v_santa from public.assignments a join public.members m on m.id = a.giver_member_id
  where a.chat_id = p_chat_id and a.status = 'active';
  if v_santa is null then perform private.err('NO_ASSIGNMENT'); end if;

  insert into public.thanks (chat_id, body, photo_path) values (p_chat_id, v_body, p_photo_path)
  on conflict (chat_id) do update set body = excluded.body, photo_path = excluded.photo_path
  returning * into v_row;

  -- Санте одно уведомление на чат: правки текста не шлют новых писем.
  perform private.notify(v_santa, v_chat.group_id, 'thanks_received', 'thanks:' || p_chat_id);
  return v_row;
end $$;

revoke execute on function public.send_thanks(uuid, text, text) from public, anon;
grant execute on function public.send_thanks(uuid, text, text) to authenticated;

-- Чат из имени файла бакета thanks: «{uid}/{chat_id}.jpg» → chat_id, иначе null.
create function private.thanks_chat_from_path(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_name ~ '^[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    then substring(p_name from '/([0-9a-f-]{36})\.jpg$')::uuid end
$$;

-- Файл благодарности читают обе стороны чата, но только из папки настоящего получателя этого чата.
create function private.thanks_object_readable(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.chat_role(private.thanks_chat_from_path(p_name)) is not null
    and exists (
      select 1 from public.chats c join public.members m on m.id = c.receiver_member_id
      where c.id = private.thanks_chat_from_path(p_name) and m.user_id::text = split_part(p_name, '/', 1)
    )
$$;

revoke execute on function private.thanks_chat_from_path(text), private.thanks_object_readable(text) from public, anon;
grant execute on function private.thanks_chat_from_path(text), private.thanks_object_readable(text) to authenticated;

-- Бакет и права на файлы. На локальном стенде схемы storage нет, там блок ничего не делает.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then return; end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('thanks', 'thanks', false, 3145728, array['image/jpeg'])
  on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

  execute $p$
    create policy thanks_files_select on storage.objects for select to authenticated
      using (bucket_id = 'thanks' and private.thanks_object_readable(name))
  $p$;
  -- Писать может только получатель чата и только в свою папку.
  execute $p$
    create policy thanks_files_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'thanks' and split_part(name, '/', 1) = auth.uid()::text
        and private.chat_role(private.thanks_chat_from_path(name)) = 'recipient')
  $p$;
  execute $p$
    create policy thanks_files_update on storage.objects for update to authenticated
      using (bucket_id = 'thanks' and split_part(name, '/', 1) = auth.uid()::text)
      with check (bucket_id = 'thanks' and split_part(name, '/', 1) = auth.uid()::text
        and private.chat_role(private.thanks_chat_from_path(name)) = 'recipient')
  $p$;
  execute $p$
    create policy thanks_files_delete on storage.objects for delete to authenticated
      using (bucket_id = 'thanks' and split_part(name, '/', 1) = auth.uid()::text)
  $p$;
end $$;
