import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { DrawPanel } from "@/components/game/DrawPanel";

export default async function DrawPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const supabase = await createClient();

  const { data: groups } = await supabase.rpc("get_my_groups");
  const group = groups?.find((g) => g.group_id === groupId);

  if (!group) redirect("/");

  if (group.status === "drawn") {
    redirect(`/groups/${groupId}/gift`);
  }

  const t = await getTranslations("game");

  if (group.my_role !== "organizer") {
    return (
      <StateMessage
        icon="⏳"
        title={t("draw.waitingTitle")}
        text={t("draw.waitingText")}
      />
    );
  }

  const { data: checkRows } = await supabase.rpc("draw_check", { p_group_id: groupId });
  const check = checkRows?.[0];

  const { data: membersRows } = await supabase.rpc("get_group_members", { p_group_id: groupId });
  const membersMap = Object.fromEntries(
    (membersRows ?? []).map((m) => [m.member_id, m.display_name]),
  );

  const blockedNames = (check?.blocked_member_ids ?? [])
    .map((id) => membersMap[id] ?? id)
    .filter(Boolean);

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <h2 className="font-display text-2xl font-bold text-pine mb-1">{t("draw.title")}</h2>
        <p className="text-muted text-sm mb-6">{t("draw.lead", { count: check?.participant_count ?? 0 })}</p>

        {check?.small_group_warning && (
          <div className="mb-4 rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-text">
            {t("draw.smallGroupWarning")}
          </div>
        )}

        {!check?.feasible && blockedNames.length > 0 && (
          <div className="mb-4 rounded-xl bg-berry-soft px-4 py-3 text-sm text-berry-dark">
            <p className="font-semibold mb-1">{t("draw.impossibleTitle")}</p>
            <p>{t("draw.impossibleText", { names: blockedNames.join(", ") })}</p>
          </div>
        )}

        <DrawPanel
          groupId={groupId}
          feasible={check?.feasible ?? false}
          participantCount={check?.participant_count ?? 0}
        />
      </Card>
    </div>
  );
}
