import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { DrawPanel } from "@/components/game/DrawPanel";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";
import { AlertIcon, HourglassIcon } from "@/components/icons";

export default async function DrawPage({ params }: PageProps<"/groups/[groupId]/draw">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/draw`);

  const { data: groups } = await supabase.rpc("get_my_groups");
  const group = groups?.find((g) => g.group_id === groupId);
  if (!group) return null; // layout уже показал «вы не участник»
  if (group.status === "drawn") redirect(`/groups/${groupId}/${group.has_assignment ? "gift" : "santa"}`);

  const t = await getTranslations("game");
  const te = await getTranslations("errors");

  if (group.my_role !== "organizer") {
    return <StateMessage icon={<HourglassIcon className="size-6" />} title={t("draw.waitingTitle")} text={t("draw.waitingText")} />;
  }

  const [{ data: checkRows, error: checkError }, { data: members }] = await Promise.all([
    supabase.rpc("draw_check", { p_group_id: groupId }),
    supabase.rpc("get_group_members", { p_group_id: groupId }),
  ]);
  const check = checkRows?.[0];
  if (checkError || !check) {
    return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te(errorCode(checkError))} />;
  }

  const names = new Map((members ?? []).map((m) => [m.member_id, m.display_name]));
  const blockedNames = (check.blocked_member_ids ?? []).map((id) => names.get(id)).filter((n): n is string => !!n);
  const tooFew = check.participant_count < 3;

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("draw.title")}</h2>
        <p className="mt-1 text-muted">{t("draw.lead", { count: check.participant_count })}</p>
      </div>

      {check.small_group_warning ? (
        <p className="rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-text">{t("draw.smallGroupWarning")}</p>
      ) : null}

      {!tooFew && !check.feasible ? (
        <div role="alert" className="rounded-xl bg-berry-soft px-4 py-3 text-sm text-berry">
          <p className="mb-1 font-semibold">{t("draw.impossibleTitle")}</p>
          <p>{blockedNames.length > 0 ? t("draw.impossibleText", { names: blockedNames.join(", ") }) : t("draw.impossibleNoNames")}</p>
          <p className="mt-1">{t("draw.removeExclusions")}</p>
          <Link href={`/groups/${groupId}/exclusions`} className="mt-2 inline-block font-semibold text-pine underline">
            {t("draw.editExclusions")}
          </Link>
        </div>
      ) : null}

      {tooFew ? <p className="text-muted">{t("draw.tooFew")}</p> : <DrawPanel groupId={groupId} feasible={check.feasible} participants={check.participant_count} />}
    </Card>
  );
}
