-- Картинки только из своего проекта Supabase (нашло жюри 06.12):
-- 1) image_url в вишлисте принимал любой https, и картинка-маячок получателя видела IP и время, когда Санта
--    открыл вишлист; теперь только файл из папки владельца в бакете wishlist (его кладёт /api/unfurl);
-- 2) аватар принимал папку avatars в любом проекте *.supabase.co; теперь только в нашем.

create function private.own_storage_prefix() returns text
language sql immutable set search_path = '' as $$
  select 'https://qbqnyujgkdqlrweylwmr.supabase.co/storage/v1/object/public/'
$$;

-- ---------------------------------------------------------------- аватар

alter table public.profiles drop constraint profiles_avatar_url_storage;
update public.profiles set avatar_url = null
where avatar_url is not null and avatar_url !~ ('^' || replace(private.own_storage_prefix(), '.', '\.') || 'avatars/' || id::text || '/[A-Za-z0-9._-]+(\?v=[0-9]+)?$');
alter table public.profiles add constraint profiles_avatar_url_own check (
  avatar_url is null
  or avatar_url ~ ('^' || replace(private.own_storage_prefix(), '.', '\.') || 'avatars/' || id::text || '/[A-Za-z0-9._-]+(\?v=[0-9]+)?$')
);

-- ---------------------------------------------------------------- картинки вишлиста

create function private.check_wishlist_image() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid;
begin
  if new.image_url is null then return new; end if;
  select m.user_id into v_owner from public.members m where m.id = new.member_id;
  if v_owner is null or new.image_url !~ ('^' || replace(private.own_storage_prefix(), '.', '\.') || 'wishlist/'
      || v_owner::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$') then
    perform private.err('VALIDATION_FAILED', 'image_url');
  end if;
  return new;
end $$;

update public.wishlist_items i set image_url = null
from public.members m
where m.id = i.member_id and i.image_url is not null
  and i.image_url !~ ('^' || replace(private.own_storage_prefix(), '.', '\.') || 'wishlist/' || m.user_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$');

create trigger wishlist_items_own_image before insert or update of image_url, member_id on public.wishlist_items
for each row execute function private.check_wishlist_image();

-- Бакет wishlist: публичное чтение по случайному имени, запись только в свою папку. Локально схемы storage нет.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then return; end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('wishlist', 'wishlist', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update set public = true, file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

  execute $p$
    create policy wishlist_own_select on storage.objects for select to authenticated
      using (bucket_id = 'wishlist' and (storage.foldername(name))[1] = auth.uid()::text)
  $p$;
  execute $p$
    create policy wishlist_own_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'wishlist' and (storage.foldername(name))[1] = auth.uid()::text)
  $p$;
  execute $p$
    create policy wishlist_own_delete on storage.objects for delete to authenticated
      using (bucket_id = 'wishlist' and (storage.foldername(name))[1] = auth.uid()::text)
  $p$;
end $$;
