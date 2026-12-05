import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { NameForm } from "@/components/auth/NameForm";
import { AccountActions } from "@/components/profile/AccountActions";
import { AvatarUpload } from "@/components/profile/AvatarUpload";
import { LanguagePicker } from "@/components/profile/LanguagePicker";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("profile"))("title") };
}

export default async function ProfilePage() {
  const { supabase, user, profile } = await requireUser("/profile");
  const { data: groups } = await supabase.rpc("get_my_groups");
  const t = await getTranslations("profile");
  const name = profile?.display_name ?? "";
  return (
    <>
      <AppHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-2 pb-16">
        <h1 className="text-3xl font-extrabold text-ink">{t("title")}</h1>
        <Card className="flex flex-col gap-5">
          <AvatarUpload userId={user.id} name={name} url={profile?.avatar_url ?? null} />
          <NameForm userId={user.id} initial={name} />
          <p className="text-sm text-muted">{t("emailLine", { email: user.email ?? "" })}</p>
        </Card>
        <Card><LanguagePicker userId={user.id} /></Card>
        <Card>
          <AccountActions userId={user.id} groupNames={Object.fromEntries((groups ?? []).map((g) => [g.group_id, g.name]))} />
        </Card>
        <p className="text-sm text-muted">{t("privacy")}</p>
      </main>
    </>
  );
}
