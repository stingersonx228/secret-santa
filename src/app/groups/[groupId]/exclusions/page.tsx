import { getTranslations } from "next-intl/server";
import { ExclusionsEditor } from "@/components/groups/ExclusionsEditor";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";

export default async function ExclusionsPage({ params }: PageProps<"/groups/[groupId]/exclusions">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/exclusions`);
  const t = await getTranslations("exclusions");
  const te = await getTranslations("errors");
  const [{ data: sets, error }, { data: members }, { data: group }] = await Promise.all([
    supabase.rpc("list_exclusions", { p_group_id: groupId }),
    supabase.rpc("get_group_members", { p_group_id: groupId }),
    supabase.from("groups").select("status").eq("id", groupId).maybeSingle(),
  ]);
  if (error) return <StateMessage tone="error" title={te(errorCode(error))} />;
  if (group?.status !== "open") return <StateMessage tone="error" title={te("GROUP_LOCKED")} />;
  return (
    <>
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>
      <ExclusionsEditor groupId={groupId} members={(members ?? []).filter((m) => m.status === "active")} sets={sets ?? []} />
    </>
  );
}
