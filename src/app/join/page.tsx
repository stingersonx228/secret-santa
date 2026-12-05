import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { WoodTitle } from "@/components/WoodTitle";
import { JoinByCode } from "@/components/groups/JoinByCode";
import { Card } from "@/components/ui/Card";

export default async function JoinPage() {
  const t = await getTranslations("groups");
  return (
    <>
      <AppHeader />
      <main className="app-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-16">
        <div><WoodTitle>{t("joinTitle")}</WoodTitle></div>
        <Card><JoinByCode /></Card>
      </main>
    </>
  );
}
