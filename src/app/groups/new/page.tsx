import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { GroupForm } from "@/components/groups/GroupForm";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("groupForm"))("titleNew") };
}

export default async function NewGroupPage() {
  await requireUser("/groups/new");
  const t = await getTranslations("groupForm");
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-2 pb-16">
        <h1 className="text-3xl font-extrabold text-ink">{t("titleNew")}</h1>
        <Card><GroupForm /></Card>
      </main>
    </>
  );
}
