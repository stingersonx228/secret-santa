import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/**
 * Для страниц, куда пускают только вошедших: без сессии отправляет на вход с возвратом,
 * без имени — на онбординг.
 */
export async function requireUser(currentPath: string, { allowNoName = false } = {}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(currentPath)}`);
  const { data: profile } = await supabase
    .from("profiles").select("id, display_name, avatar_url, locale").eq("id", user.id).maybeSingle();
  if (!allowNoName && !profile?.display_name) redirect(`/onboarding?next=${encodeURIComponent(currentPath)}`);
  return { supabase, user, profile };
}
