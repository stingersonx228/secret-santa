import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { OrganizerView } from "@/components/game/OrganizerView";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";
import { AlertIcon, GiftIcon, HourglassIcon, LockIcon, SparklesIcon } from "@/components/icons";

export default async function ProgressPage({ params }: PageProps<"/groups/[groupId]/progress">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/progress`);
  const t = await getTranslations("game");
  const te = await getTranslations("errors");

  const { data: groups } = await supabase.rpc("get_my_groups");
  const group = groups?.find((g) => g.group_id === groupId);

  if (group?.my_role !== "organizer") {
    return <StateMessage icon={<LockIcon className="size-6" />} title={t("progress.forbiddenTitle")} text={t("progress.forbiddenText")} />;
  }

  if (group.status !== "drawn") {
    return <StateMessage icon={<HourglassIcon className="size-6" />} title={t("progress.noDrawTitle")} text={t("progress.noDrawText")} />;
  }

  const { data: rows, error } = await supabase.rpc("get_group_progress", { p_group_id: groupId });
  if (error) return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te(errorCode(error))} />;
  const progress = rows?.[0];

  if (!progress) {
    return <StateMessage icon={<GiftIcon className="size-6" />} title={t("progress.noDataTitle")} />;
  }

  const { total, bought, received } = progress;
  const boughtPct = total > 0 ? Math.round((bought / total) * 100) : 0;
  const receivedPct = total > 0 ? Math.round((received / total) * 100) : 0;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold text-ink">{t("progress.title")}</h2>
      <p className="text-sm text-muted">{t("progress.lead", { total })}</p>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-5 text-center">
          <p className="text-4xl font-display font-bold text-pine">{bought}</p>
          <p className="text-sm text-muted mt-1">{t("progress.bought", { total })}</p>
          <div className="mt-3 h-2 rounded-full bg-line overflow-hidden">
            <div className="h-full rounded-full bg-pine transition-all" style={{ width: `${boughtPct}%` }} />
          </div>
        </Card>
        <Card className="p-5 text-center">
          <p className="text-4xl font-display font-bold text-gold">{received}</p>
          <p className="text-sm text-muted mt-1">{t("progress.received", { total })}</p>
          <div className="mt-3 h-2 rounded-full bg-line overflow-hidden">
            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${receivedPct}%` }} />
          </div>
        </Card>
      </div>

      {received === total && total > 0 && (
        <div className="rounded-2xl bg-gold-soft px-5 py-4 text-center">
          <SparklesIcon aria-hidden className="mx-auto mb-1 size-7 text-gold-text" />
          <p className="font-semibold text-gold-text">{t("progress.complete")}</p>
        </div>
      )}

      <OrganizerView supabase={supabase} groupId={groupId} total={total} />
    </div>
  );
}
