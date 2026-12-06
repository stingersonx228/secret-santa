import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { GroupGarland } from "@/components/groups/GroupGarland";
import { InviteShare } from "@/components/groups/InviteShare";
import { LeaveGroup } from "@/components/groups/LeaveGroup";
import { MemberActions } from "@/components/groups/MemberActions";
import { NextStep } from "@/components/groups/NextStep";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth";

export default async function GroupPage({ params }: PageProps<"/groups/[groupId]">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}`);
  const [{ data: group }, { data: members }, { data: mine }] = await Promise.all([
    supabase.from("groups").select("id, name, budget_amount, budget_currency, draw_at, drawn_at, exchange_at, invite_code, status, draw_failed_at").eq("id", groupId).maybeSingle(),
    supabase.rpc("get_group_members", { p_group_id: groupId }),
    supabase.rpc("get_my_groups"),
  ]);
  if (!group || !members) return null; // layout уже показал «вы не участник»
  const me = mine?.find((g) => g.group_id === groupId);
  const organizer = me?.my_role === "organizer";
  const open = group.status === "open";
  const t = await getTranslations("groups");
  const format = await getFormatter();
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short" });
  const money = format.number(Number(group.budget_amount), { style: "currency", currency: group.budget_currency, maximumFractionDigits: 0 });
  const active = members.filter((m) => m.status === "active");
  const filled = active.filter((m) => m.wishlist_filled).length;
  const myWishlistFilled = !!members.find((m) => m.is_me)?.wishlist_filled;
  // После жеребьёвки подсказке нужна только своя пара (кому я дарю), её и так видит владелец.
  const { data: assignRows } = !open && me?.has_assignment
    ? await supabase.rpc("get_my_assignment", { p_group_id: groupId })
    : { data: null };
  const assignment = assignRows?.[0];

  return (
    <>
      <NextStep
        groupId={groupId}
        open={open}
        organizer={organizer}
        activeCount={active.length}
        myWishlistFilled={myWishlistFilled}
        drawAt={group.draw_at}
        exchangeAt={group.exchange_at}
        giftee={assignment ? { name: assignment.receiver_display_name, bought: assignment.bought } : null}
      />

      <GroupGarland members={members} drawn={!open} />

      <Card className="grid gap-4 sm:grid-cols-3">
        <div><p className="text-sm text-muted">{t("budget")}</p><p className="text-lg font-bold text-ink">{money}</p></div>
        {/* После жеребьёвки показываем, когда она прошла на самом деле: досрочно организатор мог провести её раньше плана. */}
        <div><p className="text-sm text-muted">{group.drawn_at ? t("drawnAt") : t("drawAt")}</p><p className="text-lg font-bold text-ink">{when(group.drawn_at ?? group.draw_at)}</p></div>
        <div><p className="text-sm text-muted">{t("exchangeAt")}</p><p className="text-lg font-bold text-ink">{when(group.exchange_at)}</p></div>
      </Card>

      {open && group.draw_failed_at && organizer ? (
        <Card className="bg-berry-soft ring-berry/30">
          <p className="font-semibold text-berry">{t("drawFailed")}</p>
          <Link href={`/groups/${groupId}/exclusions`} className="mt-2 inline-block font-semibold text-pine underline">{t("editExclusions")}</Link>
        </Card>
      ) : null}


      {open ? (
        <Card id="invite" className="flex scroll-mt-4 flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">{t("inviteTitle")}</h2>
          <p className="text-muted">{t("inviteText")}</p>
          <InviteShare code={group.invite_code} />
        </Card>
      ) : null}

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="members-title" className="text-xl font-bold text-ink">{t("membersTitle", { count: active.length })}</h2>
          <p className="text-sm text-muted">{t("wishlistsFilled", { filled, total: active.length })}</p>
        </div>
        <ul aria-labelledby="members-title" className="flex flex-col divide-y divide-line">
          {members.map((m) => (
            <li key={m.member_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-3">
                <Avatar name={m.display_name} url={m.avatar_url} />
                <div>
                  <p className="font-semibold text-ink">
                    {m.status === "left" ? t("leftMember") : m.display_name}
                    {m.is_me ? <span className="ml-1 text-sm font-normal text-muted">({t("you")})</span> : null}
                  </p>
                  <p className="text-sm text-muted">
                    {m.role === "organizer" ? t("roleOrganizer") : t("roleParticipant")}
                    {m.status === "active" ? ` · ${m.wishlist_filled ? t("wishlistReady") : t("wishlistEmpty")}` : ""}
                  </p>
                </div>
              </div>
              {organizer && !m.is_me && m.status === "active" ? (
                <MemberActions groupId={groupId} memberId={m.member_id} name={m.display_name ?? ""} canRemove={open} />
              ) : null}
            </li>
          ))}
        </ul>
      </Card>

      {open && !organizer ? <LeaveGroup groupId={groupId} /> : null}
      {open && organizer ? <p className="text-sm text-muted">{t("organizerLeaveHint")}</p> : null}
    </>
  );
}
