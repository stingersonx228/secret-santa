import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { GiftIcon } from "./icons";
import { LocaleSwitcher } from "./LocaleSwitcher";

/** Шапка внутренних страниц: логотип, «Мои группы», «Профиль» или «Войти», язык. */
export async function AppHeader() {
  const t = await getTranslations("nav");
  const tc = await getTranslations("common");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <header className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link href={user ? "/groups" : "/"} className="flex min-h-12 items-center gap-2 text-pine">
        <span className="grid size-10 place-items-center rounded-full bg-pine text-gold-light">
          <GiftIcon className="size-5" aria-hidden />
        </span>
        <span className="font-display text-xl font-bold">{tc("appName")}</span>
      </Link>
      <nav className="flex items-center gap-1">
        {user ? (
          <>
            <Link href="/groups" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-pine hover:bg-pine-soft">{t("groups")}</Link>
            <Link href="/profile" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-pine hover:bg-pine-soft">{t("profile")}</Link>
          </>
        ) : (
          <Link href="/login" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-pine hover:bg-pine-soft">{t("login")}</Link>
        )}
        <LocaleSwitcher className="ml-1" />
      </nav>
    </header>
  );
}
