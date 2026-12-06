import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppBackdrop } from "@/components/AppBackdrop";
import { SiteHeader } from "@/components/SiteHeader";
import { CompassIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/Button";
import { StateMessage } from "@/components/ui/StateMessage";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <>
      {/* Тот же ночной лес, что на остальных экранах: без него 404 была на голом чёрном фоне. */}
      <AppBackdrop />
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4">
        <StateMessage
          icon={<CompassIcon className="size-7" />}
          title={t("notFoundTitle")}
          text={t("notFoundText")}
          action={
            <Link href="/" className={buttonClasses("primary")}>
              {t("goHome")}
            </Link>
          }
        />
      </main>
    </>
  );
}
