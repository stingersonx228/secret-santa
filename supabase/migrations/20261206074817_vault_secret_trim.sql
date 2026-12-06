-- Секреты из Vault читаются без пробелов и переводов строк по краям: при вставке в SQL Editor легко
-- прихватить «\n», и секрет вебхука Telegram переставал совпадать с заголовком от Telegram (06.12).
create or replace function private.vault_secret(p_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_name;
  return nullif(btrim(v, E' \t\r\n'), '');
exception when undefined_table or invalid_schema_name then
  return null;
end $$;

revoke execute on function private.vault_secret(text) from public, anon, authenticated;
