import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { StateMessage } from "@/components/ui/StateMessage";
import { RevealPanel } from "@/components/game/RevealPanel";

export default async function RevealPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const t = await getTranslations("game");

  const { data: groups } = await supabase.rpc("get_my_groups");
  const group = groups?.find((g) => g.group_id === groupId);

  if (!group || group.status !== "drawn") {
    return <StateMessage icon="🎁" title={t("reveal.noDrawTitle")} text={t("reveal.noDrawText")} />;
  }

  const { data: assignRows } = await supabase.rpc("get_my_assignment", { p_group_id: groupId });
  const assignment = assignRows?.[0];

  if (!assignment) {
    return <StateMessage icon="🎄" title={t("reveal.noAssignmentTitle")} text={t("reveal.noAssignmentText")} />;
  }

  const { data: revealRows } = await supabase.rpc("get_reveals", { p_group_id: groupId });

  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl font-bold text-pine">{t("reveal.title")}</h2>
      <RevealPanel
        groupId={groupId}
        initialAssignment={{
          revealed: assignment.revealed,
          receiver_display_name: assignment.receiver_display_name,
          receiver_avatar_url: assignment.receiver_avatar_url,
        }}
        initialReveals={revealRows ?? []}
      />
    </div>
  );
}
