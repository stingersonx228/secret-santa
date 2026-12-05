import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { BoughtToggle } from "@/components/game/BoughtToggle";

export default async function GiftPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const t = await getTranslations("game");

  const { data: assignRows } = await supabase.rpc("get_my_assignment", { p_group_id: groupId });
  const assignment = assignRows?.[0];

  if (!assignment) {
    return (
      <StateMessage icon="🎁" title={t("gift.noAssignmentTitle")} text={t("gift.noAssignmentText")} />
    );
  }

  const memberId = assignment.receiver_member_id;
  const [{ data: wishlist }, { data: items }] = await Promise.all([
    supabase.from("wishlists").select("do_not_gift, sizes").eq("member_id", memberId).maybeSingle(),
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url, price_text")
      .eq("member_id", memberId)
      .order("position"),
  ]);

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <div className="flex items-center gap-3 mb-4">
          {assignment.receiver_avatar_url ? (
            <img
              src={assignment.receiver_avatar_url}
              alt=""
              className="size-12 rounded-full object-cover ring-2 ring-line"
            />
          ) : (
            <div className="size-12 rounded-full bg-pine-soft flex items-center justify-center text-pine font-bold text-lg">
              {assignment.receiver_display_name?.[0] ?? "?"}
            </div>
          )}
          <div>
            <p className="text-xs text-muted uppercase tracking-wide">{t("gift.toLabel")}</p>
            <p className="font-display text-xl font-bold">{assignment.receiver_display_name}</p>
          </div>
        </div>

        <BoughtToggle groupId={groupId} bought={assignment.bought} />

        <Link
          href={`/groups/${groupId}/chat/${assignment.chat_id}`}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-(--radius-control) border border-line py-2.5 text-sm font-semibold text-pine hover:bg-pine-soft transition-colors"
        >
          💬 {t("gift.chatLink")}
        </Link>
      </Card>

      <Card className="p-6">
        <h2 className="font-display text-lg font-bold mb-3">{t("gift.wishlistTitle")}</h2>
        {!items || items.length === 0 ? (
          <p className="text-sm text-muted">{t("gift.wishlistEmpty")}</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                <p className="font-semibold text-sm">{item.title}</p>
                {item.price_text && <p className="text-xs text-muted mt-0.5">{item.price_text}</p>}
                {item.comment && <p className="text-xs text-muted mt-1">{item.comment}</p>}
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-pine underline mt-1 inline-block"
                  >
                    {t("gift.itemLink")} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {wishlist?.do_not_gift && (
        <Card className="p-5">
          <p className="text-xs text-muted uppercase tracking-wide mb-1">{t("gift.doNotGiftLabel")}</p>
          <p className="text-sm">{wishlist.do_not_gift}</p>
        </Card>
      )}

      {wishlist?.sizes && (
        <Card className="p-5">
          <p className="text-xs text-muted uppercase tracking-wide mb-1">{t("gift.sizesLabel")}</p>
          <p className="text-sm">{wishlist.sizes}</p>
        </Card>
      )}
    </div>
  );
}
