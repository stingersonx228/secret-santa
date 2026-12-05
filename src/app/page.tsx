import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SiteHeader } from "@/components/SiteHeader";
import { HeroTitle } from "@/components/hero/HeroTitle";
import { LockIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/Button";

export default async function HomePage() {
  const t = await getTranslations("home");

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-[#050706]">
      <SiteHeader />
      <main className="flex w-full flex-1 flex-col items-center pb-14 text-center">
        <div className="w-[106%] max-w-[1240px] sm:w-full">
          <HeroTitle />
        </div>

        <div className="relative -mt-[6%] flex flex-col items-center px-6 sm:-mt-[12%] sm:px-10">
          <p className="max-w-md text-lg text-frost sm:text-xl">{t("tagline")}</p>

          <div className="mt-10 flex w-full flex-col items-center gap-8 sm:w-auto sm:flex-row sm:items-start sm:gap-12">
            <div className="flex flex-col items-center gap-3">
              <Link href="/join" className={buttonClasses("primary", "lg", "min-w-48 px-9 text-xl")}>
                {t("play")}
              </Link>
              <span className="text-sm text-frost">{t("playHint")}</span>
            </div>
            <div className="flex flex-col items-center gap-3">
              <Link href="/groups/new" className={buttonClasses("secondary", "lg", "px-9 text-xl")}>
                {t("gather")}
              </Link>
              <span className="text-sm text-frost">{t("gatherHint")}</span>
            </div>
          </div>
        </div>

        <p className="mt-auto flex max-w-md items-start gap-2.5 px-6 pt-16 text-left text-sm leading-relaxed text-frost">
          <LockIcon className="mt-0.5 size-4 shrink-0 text-amber" />
          {t("promise")}
        </p>
      </main>
    </div>
  );
}
