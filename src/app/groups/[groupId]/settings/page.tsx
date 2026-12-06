import { getTranslations } from "next-intl/server";
import { DeleteGroup } from "@/components/groups/DeleteGroup";
import { GroupForm } from "@/components/groups/GroupForm";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";

export default async function SettingsPage({ params }: PageProps<"/groups/[groupId]/settings">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/settings`);
  const [{ data: group }, { data: mine }] = await Promise.all([
    supabase.from("groups").select("id, name, budget_amount, budget_currency, draw_at, exchange_at, status, hide_recipient").eq("id", groupId).maybeSingle(),
    supabase.rpc("get_my_groups"),
  ]);
  const te = await getTranslations("errors");
  const t = await getTranslations("groupForm");
  if (!group || mine?.find((g) => g.group_id === groupId)?.my_role !== "organizer") return <StateMessage tone="error" title={te("NOT_ORGANIZER")} />;
  return (
    <>
      <Card className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold text-ink">{t("titleEdit")}</h2>
        <GroupForm initial={{ ...group, budget_amount: Number(group.budget_amount) }} />
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-berry">{t("dangerTitle")}</h2>
        <p className="text-muted">{t("deleteText")}</p>
        <DeleteGroup groupId={groupId} name={group.name} />
      </Card>
    </>
  );
}
