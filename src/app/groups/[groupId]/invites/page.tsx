import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { InviteImport } from "@/components/groups/InviteImport";
import { InviteList } from "@/components/groups/InviteList";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";

/** Корпоративный режим: импорт списка участников и статусы приглашений. Только организатор. */
export default async function InvitesPage({ params }: PageProps<"/groups/[groupId]/invites">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/invites`);
  const [{ data: group }, { data: invites, error }] = await Promise.all([
    supabase.from("groups").select("name, status, invite_code").eq("id", groupId).maybeSingle(),
    supabase.rpc("get_group_invites", { p_group_id: groupId }),
  ]);
  const t = await getTranslations("invites");
  const te = await getTranslations("errors");
  if (error) return <StateMessage tone="error" title={te(errorCode(error))} />;
  if (!group) return null; // layout уже показал «вы не участник»
  const open = group.status === "open";

  return (
    <>
      <div>
        <Link href={`/groups/${groupId}`} className="-my-2.5 inline-flex min-h-10 items-center text-sm font-semibold text-pine underline underline-offset-4">{t("back")}</Link>
        <h2 className="mt-2 text-2xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>

      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">{t("importTitle")}</h2>
        {open ? <InviteImport groupId={groupId} /> : <p className="text-muted">{t("locked")}</p>}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">{t("listTitle", { count: invites?.length ?? 0 })}</h2>
        <InviteList invites={invites ?? []} groupName={group.name} code={group.invite_code} open={open} />
      </Card>
    </>
  );
}
