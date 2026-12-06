"use server";

import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from "./config";

export async function setLocale(locale: string): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  (await cookies()).set(LOCALE_COOKIE, locale, {
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: "lax",
    path: "/",
  });
  // Уведомления и письма собираются в базе на языке профиля: без этого переключатель в шапке
  // менял только интерфейс, а лента оставалась на старом языке (нашло жюри 06.12).
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { error } = await supabase.from("profiles").update({ locale }).eq("id", user.id);
    if (error) console.error("setLocale: profile locale not saved", error.message);
  }
  return { ok: true };
}
