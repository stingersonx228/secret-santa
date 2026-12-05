import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { WoodTitle } from "@/components/WoodTitle";
import { NameForm } from "@/components/auth/NameForm";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth";
import { safeNext } from "@/lib/errors";

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const raw = (await searchParams).next;
  const next = safeNext(typeof raw === "string" ? raw : null);
  const { user, profile } = await requireUser("/onboarding", { allowNoName: true });
  if (profile?.display_name) redirect(next);
  const t = await getTranslations("profile");
  return (
    <>
      <AppHeader />
      <main className="app-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-16">
        <div>
          <WoodTitle>{t("onboardingTitle")}</WoodTitle>
          <p className="mt-4 text-muted">{t("onboardingLead")}</p>
        </div>
        <Card><NameForm userId={user.id} initial="" next={next} /></Card>
      </main>
    </>
  );
}
