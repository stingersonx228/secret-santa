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
  const [{ data: sets, error }, { data: members }, { data: group }, { data: checkRows }] = await Promise.all([
    supabase.rpc("list_exclusions", { p_group_id: groupId }),
    supabase.rpc("get_group_members", { p_group_id: groupId }),
    supabase.from("groups").select("status").eq("id", groupId).maybeSingle(),
    supabase.rpc("draw_check", { p_group_id: groupId }),
  ]);
  // Сразу показываем последствия исключений: сложится ли жеребьёвка и кому не хватит получателя.
  const check = checkRows?.[0];
  const names = new Map((members ?? []).map((m) => [m.member_id, m.display_name]));
  const blocked = (check?.blocked_member_ids ?? []).map((id) => names.get(id)).filter((n): n is string => !!n);
  if (error) return <StateMessage tone="error" title={te(errorCode(error))} />;
  if (group?.status !== "open") return <StateMessage tone="error" title={te("GROUP_LOCKED")} />;
  return (
    <>
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>
      {check && check.participant_count >= 3 ? (
        <p
          role="status"
          className={check.feasible ? "rounded-xl bg-pine-soft px-4 py-3 text-sm text-pine" : "rounded-xl bg-berry-soft px-4 py-3 text-sm text-berry"}
        >
          {check.feasible
            ? t("feasible")
            : blocked.length > 0
              ? t("infeasibleNames", { names: blocked.join(", ") })
              : t("infeasible")}
        </p>
      ) : null}
      <ExclusionsEditor groupId={groupId} members={(members ?? []).filter((m) => m.status === "active")} sets={sets ?? []} />
    </>
  );
}
