import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SiteHeader } from "@/components/SiteHeader";
import { GarlandFrame } from "@/components/garland/GarlandFrame";
import { EntryBranches } from "@/components/scene/EntryBranches";
import { WinterScene } from "@/components/scene/WinterScene";
import { buttonClasses } from "@/components/ui/Button";

export default async function HomePage() {
  const t = await getTranslations("home");
  const common = await getTranslations("common");

  return (
    <>
      <WinterScene />
      <EntryBranches />
      <SiteHeader />
      <main className="entry-reveal mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-5 pt-[14vh] pb-16 sm:gap-12 sm:px-8 sm:pt-[12vh]">
        <GarlandFrame perSide={7} seed={1205} className="px-6 pt-10 pb-12 sm:px-12 sm:pt-12 sm:pb-14">
          <div className="flex flex-col gap-7">
            <div>
              <h1 className="text-5xl leading-[1.02] font-extrabold text-snow drop-shadow-[0_0_18px_rgb(245_181_74/0.25)] sm:text-7xl">
                {common("appName")}
              </h1>
              <p className="mt-4 max-w-md text-lg text-frost sm:text-xl">{t("tagline")}</p>
            </div>
            <div className="flex flex-col items-start gap-2">
              <Link href="/join" className={buttonClasses("primary", "lg", "min-w-48 px-8 text-xl")}>
                {t("play")}
              </Link>
              <span className="text-sm text-frost">{t("playHint")}</span>
            </div>
          </div>
        </GarlandFrame>

        <GarlandFrame perSide={4} seed={77} className="w-full self-start px-6 py-8 sm:w-auto sm:min-w-96 sm:px-10">
          <div className="flex flex-col items-start gap-2">
            <Link href="/groups/new" className={buttonClasses("secondary", "lg", "min-w-48 px-8 text-xl")}>
              {t("gather")}
            </Link>
            <span className="text-sm text-frost">{t("gatherHint")}</span>
          </div>
        </GarlandFrame>

        <p className="max-w-md self-start rounded-(--radius-control) bg-night/75 px-4 py-3 text-sm leading-relaxed text-frost backdrop-blur-sm">
          {t("promise")}
        </p>
      </main>
    </>
  );
}
