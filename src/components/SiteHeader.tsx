import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { GiftIcon } from "./icons";
import { LocaleSwitcher } from "./LocaleSwitcher";

export async function SiteHeader() {
  const t = await getTranslations("common");
  const tn = await getTranslations("nav");
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link href="/" className="flex min-h-12 items-center gap-2 text-snow">
        <span className="grid size-10 place-items-center rounded-full bg-night-high text-amber">
          <GiftIcon className="size-5" aria-hidden />
        </span>
        <span className="sr-only font-display text-xl font-bold whitespace-nowrap sm:not-sr-only">{t("appName")}</span>
      </Link>
      <nav className="flex items-center gap-1">
        <Link href="/login" className="min-h-12 rounded-full px-3 py-3 text-sm font-semibold text-snow hover:bg-night-high">{tn("login")}</Link>
        <LocaleSwitcher />
      </nav>
    </header>
  );
}
