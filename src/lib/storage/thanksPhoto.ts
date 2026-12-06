import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../../supabase/database.types";

/** Подписанная ссылка на фото благодарности на час. Права проверяет политика бакета thanks: только стороны чата. */
export async function signedThanksPhoto(supabase: SupabaseClient<Database>, path: string | null, updatedAt?: string | null) {
  if (!path) return null;
  const { data } = await supabase.storage.from("thanks").createSignedUrl(path, 3600);
  if (!data?.signedUrl) return null;
  // Новое фото по тому же пути: метка времени не даёт браузеру показать старое из кэша.
  return updatedAt ? `${data.signedUrl}&v=${new Date(updatedAt).getTime()}` : data.signedUrl;
}
