import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { JoinByCode } from "@/components/groups/JoinByCode";
import { Card } from "@/components/ui/Card";

export default async function JoinPage() {
  const t = await getTranslations("groups");
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-2 pb-16">
        <h1 className="text-3xl font-extrabold text-ink">{t("joinTitle")}</h1>
        <Card><JoinByCode /></Card>
      </main>
    </>
  );
}
