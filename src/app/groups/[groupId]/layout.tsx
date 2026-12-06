import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/groups/DemoBanner";
import { GroupNav } from "@/components/groups/GroupNav";
import { WoodTitle } from "@/components/WoodTitle";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";

export default async function GroupLayout({ children, params }: LayoutProps<"/groups/[groupId]">) {
  const { groupId } = await params;
  const { supabase, user } = await requireUser(`/groups/${groupId}`);
  // Баннер сброса только в демо-группах (владелец — демо-герой), а не во всех группах демо-аккаунта.
  const { data: owner } = user.email?.endsWith("@demo.santa.test")
    ? await supabase.from("groups").select("owner_id").eq("id", groupId).maybeSingle()
    : { data: null };
  const isDemo = owner?.owner_id?.startsWith("de000000-0000-4000-8000-") ?? false;
  const { data: groups } = await supabase.rpc("get_my_groups");
  const group = groups?.find((g) => g.group_id === groupId);
  const { data: unreadRows } = group?.status === "drawn"
    ? await supabase.rpc("get_unread_counts", { p_group_id: groupId })
    : { data: null };
  const unread = unreadRows?.[0];
  const t = await getTranslations("groups");
  const te = await getTranslations("errors");

  return (
    <>
      <AppHeader />
      {group ? (
        <>
          <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-2 sm:px-6">
            <WoodTitle kicker={group.status === "drawn" ? t("statusDrawn") : t("statusOpen")}>{group.name}</WoodTitle>
          </div>
          {isDemo ? <DemoBanner /> : null}
          <GroupNav
            groupId={groupId}
            status={group.status}
            role={group.my_role}
            hasAssignment={group.has_assignment}
            unreadGift={unread?.as_santa ?? 0}
            unreadSanta={unread?.as_recipient ?? 0}
          />
          <main className="app-rise mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-6 pb-16 sm:px-6">{children}</main>
        </>
      ) : (
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16">
          <StateMessage tone="error" title={te("NOT_MEMBER")} text={t("notMemberText")} />
        </main>
      )}
    </>
  );
}
