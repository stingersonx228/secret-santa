import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { GiftIcon } from "./icons";
import { LocaleSwitcher } from "./LocaleSwitcher";

export async function SiteHeader() {
  const t = await getTranslations("common");
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link href="/" className="flex min-h-12 items-center gap-2 text-pine">
        <span className="grid size-10 place-items-center rounded-full bg-pine text-gold-light">
          <GiftIcon className="size-5" aria-hidden />
        </span>
        <span className="font-display text-xl font-bold">{t("appName")}</span>
      </Link>
      <LocaleSwitcher />
    </header>
  );
}
