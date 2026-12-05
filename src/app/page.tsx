import { getLocale } from "next-intl/server";
import { SiteHeader } from "@/components/SiteHeader";
import { Landing } from "@/components/landing/Landing";
import { landingCopy } from "@/components/landing/copy";
import { isLocale } from "@/i18n/config";

export default async function HomePage() {
  const locale = await getLocale();
  return (
    <>
      <div className="absolute inset-x-0 top-0 z-30">
        <SiteHeader />
      </div>
      <Landing copy={landingCopy[isLocale(locale) ? locale : "ru"]} />
    </>
  );
}
