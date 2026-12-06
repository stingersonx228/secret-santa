import { getTranslations } from "next-intl/server";
import { AlertIcon, UsersIcon } from "@/components/icons";
import { PoolCard, type ContributionRow } from "@/components/pool/PoolCard";
import { PoolCreateForm } from "@/components/pool/PoolCreateForm";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";

export default async function PoolPage({ params }: PageProps<"/groups/[groupId]/pool">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/pool`);
  const t = await getTranslations("pool");
  const te = await getTranslations("errors");
  // Сборы, где получатель — я, база не отдаёт вовсе, поэтому экран ничего не фильтрует сам.
  const [{ data: pools, error }, { data: contributions }, { data: members }, { data: group }] = await Promise.all([
    supabase.rpc("get_group_pools", { p_group_id: groupId }),
    supabase.rpc("get_pool_contributions", { p_group_id: groupId }),
    supabase.rpc("get_group_members", { p_group_id: groupId }),
    supabase.from("groups").select("budget_currency").eq("id", groupId).maybeSingle(),
  ]);
  if (error || !pools || !group) {
    return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te(errorCode(error))} />;
  }

  const byPool = new Map<string, ContributionRow[]>();
  for (const c of contributions ?? []) byPool.set(c.pool_id, [...(byPool.get(c.pool_id) ?? []), c]);
  const recipients = (members ?? [])
    .filter((m) => m.status === "active" && !m.is_me)
    .map((m) => ({ member_id: m.member_id, display_name: m.display_name }));

  return (
    <>
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>
      <PoolCreateForm groupId={groupId} currency={group.budget_currency} members={recipients} />
      {pools.length === 0 ? (
        <StateMessage icon={<UsersIcon className="size-6" />} title={t("emptyTitle")} text={t("emptyText")} />
      ) : (
        <div className="flex flex-col gap-4">
          {pools.map((p) => <PoolCard key={p.pool_id} pool={p} contributions={byPool.get(p.pool_id) ?? []} />)}
        </div>
      )}
    </>
  );
}
