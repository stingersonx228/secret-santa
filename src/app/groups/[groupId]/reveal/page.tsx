import { getFormatter, getTranslations } from "next-intl/server";
import { StateMessage } from "@/components/ui/StateMessage";
import { RevealPanel } from "@/components/game/RevealPanel";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";
import { AlertIcon, GiftIcon } from "@/components/icons";

export default async function RevealPage({ params }: PageProps<"/groups/[groupId]/reveal">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/reveal`);
  const t = await getTranslations("game");
  const te = await getTranslations("errors");

  const { data: groups } = await supabase.rpc("get_my_groups");
  const group = groups?.find((g) => g.group_id === groupId);
  if (!group || group.status !== "drawn") {
    return <StateMessage icon={<GiftIcon className="size-6" />} title={t("reveal.noDrawTitle")} text={t("reveal.noDrawText")} />;
  }

  const [{ data: assignRows, error }, { data: revealRows }, { data: myMemberId }] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_group_id: groupId }),
    supabase.rpc("get_reveals", { p_group_id: groupId }),
    supabase.rpc("get_my_member_id", { p_group_id: groupId }),
  ]);
  if (error) return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te(errorCode(error))} />;
  const assignment = assignRows?.[0];

  return (
    <>
      <h2 className="text-2xl font-bold text-ink">{t("reveal.title")}</h2>
      {/* Без своей пары (даритель ушёл) участник всё равно видит общие раскрытия. */}
      <RevealPanel
        groupId={groupId}
        exchangeAt={group.exchange_at}
        exchangeAtLabel={(await getFormatter()).dateTime(new Date(group.exchange_at), { dateStyle: "long", timeStyle: "short" })}
        myMemberId={myMemberId ?? null}
        initialAssignment={
          assignment
            ? { revealed: assignment.revealed, receiver_display_name: assignment.receiver_display_name, receiver_avatar_url: assignment.receiver_avatar_url }
            : null
        }
        initialReveals={revealRows ?? []}
      />
    </>
  );
}
