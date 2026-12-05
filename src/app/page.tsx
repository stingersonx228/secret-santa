import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SiteHeader } from "@/components/SiteHeader";
import { GarlandWrap } from "@/components/garland/GarlandWrap";
import { LockIcon } from "@/components/icons";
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
      <main className="entry-reveal mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pt-[15vh] pb-16 sm:px-10 sm:pt-[13vh]">
        <GarlandWrap turns={3} radius={64} lean={12} bulbsPerTurn={7} seed={1205} delay={1.1} wide={{ turns: 5, radius: 72, lean: 5, bulbsPerTurn: 6 }} className="my-8 w-min sm:my-10 sm:w-max">
          <h1 className="text-[3.4rem] leading-[0.98] font-extrabold tracking-[-0.01em] text-balance text-snow [text-shadow:0_0_28px_rgb(245_181_74/0.28)] sm:text-[5.5rem]">
            {common("appName")}
          </h1>
        </GarlandWrap>

        <p className="mt-6 max-w-md text-lg text-pretty text-frost sm:text-xl">{t("tagline")}</p>

        <div className="mt-14 flex flex-col gap-14 sm:flex-row sm:items-start sm:gap-16">
          <div className="flex flex-col items-start gap-9">
            <GarlandWrap turns={2} radius={70} lean={10} bulbsPerTurn={5} seed={31} delay={1.7}>
              <Link href="/join" className={buttonClasses("primary", "lg", "min-w-44 px-8 text-xl")}>
                {t("play")}
              </Link>
            </GarlandWrap>
            <span className="text-sm text-frost">{t("playHint")}</span>
          </div>
          <div className="flex flex-col items-start gap-9">
            <GarlandWrap turns={2} radius={70} lean={10} bulbsPerTurn={4} seed={58} delay={2}>
              <Link href="/groups/new" className={buttonClasses("secondary", "lg", "px-8 text-xl")}>
                {t("gather")}
              </Link>
            </GarlandWrap>
            <span className="text-sm text-frost">{t("gatherHint")}</span>
          </div>
        </div>

        <p className="mt-auto flex max-w-md items-start gap-2.5 pt-16 text-sm leading-relaxed text-frost [text-shadow:0_1px_8px_var(--color-night)]">
          <LockIcon className="mt-0.5 size-4 shrink-0 text-amber" />
          {t("promise")}
        </p>
      </main>
    </>
  );
}
