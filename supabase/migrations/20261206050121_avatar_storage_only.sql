-- Аватар только из своего Storage: своя папка в бакете avatars проекта Supabase.
-- Раньше подходил любой https-адрес, и картинка с чужого сервера видела IP всей группы (нашло жюри 06.12).
update public.profiles set avatar_url = null
where avatar_url is not null
  and avatar_url !~ ('^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/avatars/' || id::text || '/[A-Za-z0-9._-]+(\?v=[0-9]+)?$');

alter table public.profiles drop constraint profiles_avatar_url_http;
alter table public.profiles
  add constraint profiles_avatar_url_storage check (
    avatar_url is null
    or avatar_url ~ ('^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/avatars/' || id::text || '/[A-Za-z0-9._-]+(\?v=[0-9]+)?$')
  );
