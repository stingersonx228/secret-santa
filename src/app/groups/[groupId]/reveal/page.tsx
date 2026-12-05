import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { RevealButton } from "@/components/game/RevealButton";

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
  const reveals = revealRows ?? [];

  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl font-bold text-pine">{t("reveal.title")}</h2>

      {!assignment.revealed ? (
        <Card className="p-6 text-center space-y-4">
          <div className="text-5xl">🎄</div>
          <p className="text-muted text-sm">{t("reveal.hint")}</p>
          <RevealButton groupId={groupId} />
        </Card>
      ) : (
        <Card className="p-6 space-y-3">
          <p className="text-xs text-muted uppercase tracking-wide">{t("reveal.yourSanta")}</p>
          <div className="flex items-center gap-3">
            {assignment.receiver_avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={assignment.receiver_avatar_url}
                alt={assignment.receiver_display_name ?? ""}
                className="size-12 rounded-full object-cover"
              />
            ) : (
              <div className="size-12 rounded-full bg-pine-soft flex items-center justify-center text-xl font-bold text-pine">
                {(assignment.receiver_display_name ?? "?")[0].toUpperCase()}
              </div>
            )}
            <p className="font-display text-xl font-bold">{assignment.receiver_display_name}</p>
          </div>
        </Card>
      )}

      {reveals.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted uppercase tracking-wide">{t("reveal.knownPairs")}</p>
          {reveals.map((r, i) => (
            <Card key={i} className="px-4 py-3 flex items-center gap-3 text-sm">
              <span className="font-semibold flex-1">{r.giver_display_name}</span>
              <span className="text-muted">→</span>
              <span className="flex-1 text-right">{r.receiver_display_name}</span>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
