import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { WoodTitle } from "@/components/WoodTitle";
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
      <main className="app-rise mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-4 pb-16">
        <div><WoodTitle>{t("title")}</WoodTitle></div>
        <Card className="flex flex-col gap-5">
          <AvatarUpload userId={user.id} name={name} url={profile?.avatar_url ?? null} />
          <NameForm userId={user.id} initial={name} />
          <p className="text-sm text-muted">{t("emailLine", { email: user.email ?? "" })}</p>
        </Card>
        <Card><LanguagePicker userId={user.id} /></Card>
        <Card>
          <AccountActions
            userId={user.id}
            groupNames={Object.fromEntries((groups ?? []).map((g) => [g.group_id, g.name]))}
            ownedGroupIds={(groups ?? []).filter((g) => g.my_role === "organizer").map((g) => g.group_id)}
            isDemo={user.email?.endsWith("@demo.santa.test") ?? false}
          />
        </Card>
        <p className="text-sm text-muted">{t("privacy")}</p>
      </main>
    </>
  );
}
