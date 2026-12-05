import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { GroupTabs } from "@/components/game/GroupTabs";

export default async function GroupLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const [{ data: groups }, { data: unreadRows }] = await Promise.all([
    supabase.rpc("get_my_groups"),
    supabase.rpc("get_unread_counts", { p_group_id: groupId }),
  ]);

  const group = groups?.find((g) => g.group_id === groupId);
  const unread = unreadRows?.[0];

  const t = await getTranslations("game");

  return (
    <div className="flex min-h-full flex-col">
      <header className="bg-pine text-cream px-4 py-3 shadow-card">
        <div className="mx-auto max-w-2xl">
          <p className="text-xs opacity-60 uppercase tracking-wide">{t("groupLabel")}</p>
          <h1 className="font-display text-xl font-bold">{group?.name ?? "…"}</h1>
        </div>
      </header>

      {group && (
        <GroupTabs
          groupId={groupId}
          status={group.status}
          role={group.my_role}
          hasAssignment={group.has_assignment}
          unreadChat={unread?.total_unread ?? 0}
        />
      )}

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
