import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { AppBackdrop } from "./AppBackdrop";
import { BellIcon, GiftIcon } from "./icons";
import { LocaleSwitcher } from "./LocaleSwitcher";

/** Шапка внутренних страниц: логотип, «Мои группы», «Профиль» или «Войти», язык. */
export async function AppHeader() {
  const t = await getTranslations("nav");
  const tc = await getTranslations("common");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  // Только счётчик непрочитанного; сама лента на /notifications.
  const { count: unread } = user
    ? await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null)
    : { count: 0 };
  return (
    <>
    <AppBackdrop />
    <header className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link href={user ? "/groups" : "/"} className="flex min-h-12 items-center gap-2 text-snow">
        <span className="grid size-10 place-items-center rounded-full bg-night-high text-amber">
          <GiftIcon className="size-5" aria-hidden />
        </span>
        <span className="font-display text-xl font-bold">{tc("appName")}</span>
      </Link>
      <nav className="flex items-center gap-1">
        {user ? (
          <>
            <Link href="/groups" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-snow hover:bg-night-high">{t("groups")}</Link>
            <Link
              href="/notifications"
              aria-label={unread ? t("notificationsUnread", { count: unread }) : t("notifications")}
              className="relative grid size-12 place-items-center rounded-full text-snow hover:bg-night-high"
            >
              <BellIcon className="size-5" aria-hidden />
              {unread ? (
                <span aria-hidden className="absolute top-1.5 right-1 grid min-w-5 place-items-center rounded-full bg-coral px-1 text-xs font-bold text-amber-ink">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </Link>
            <Link href="/profile" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-snow hover:bg-night-high">{t("profile")}</Link>
          </>
        ) : (
          <Link href="/login" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-snow hover:bg-night-high">{t("login")}</Link>
        )}
        <LocaleSwitcher className="ml-1" />
      </nav>
    </header>
    </>
  );
}
