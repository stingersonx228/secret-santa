import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { BoughtToggle } from "@/components/game/BoughtToggle";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";
import { AlertIcon, ChatIcon, GiftIcon } from "@/components/icons";

/** Только http(s): ссылку из чужого вишлиста не даём открыть как javascript: или data:. */
const safeHref = (url: string) => (/^https?:\/\//i.test(url) ? url : null);

export default async function GiftPage({ params }: PageProps<"/groups/[groupId]/gift">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/gift`);
  const t = await getTranslations("game");
  const te = await getTranslations("errors");

  const { data: assignRows, error } = await supabase.rpc("get_my_assignment", { p_group_id: groupId });
  if (error) return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te(errorCode(error))} />;

  const assignment = assignRows?.[0];
  if (!assignment) {
    return <StateMessage icon={<GiftIcon className="size-6" />} title={t("gift.noAssignmentTitle")} text={t("gift.noAssignmentText")} />;
  }

  const memberId = assignment.receiver_member_id;
  const [{ data: wishlist }, { data: items }] = await Promise.all([
    supabase.from("wishlists").select("do_not_gift, sizes").eq("member_id", memberId).maybeSingle(),
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url, price_text")
      .eq("member_id", memberId)
      .order("position")
      .order("created_at"),
  ]);
  const hasItems = !!items && items.length > 0;

  return (
    <>
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Avatar name={assignment.receiver_display_name} url={assignment.receiver_avatar_url} size="lg" />
          <div>
            <p className="text-sm text-muted">{t("gift.toLabel")}</p>
            <p className="font-display text-2xl font-bold text-ink">{assignment.receiver_display_name}</p>
          </div>
        </div>
        <BoughtToggle groupId={groupId} bought={assignment.bought} />
        <Link href={`/groups/${groupId}/chat/${assignment.chat_id}`} className={buttonClasses("secondary")}>
          <ChatIcon aria-hidden className="size-5" />
          {t("gift.chatLink")}
        </Link>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">{t("gift.wishlistTitle")}</h2>
        {hasItems ? (
          <ul className="flex flex-col divide-y divide-line">
            {items.map((item) => {
              const href = item.url ? safeHref(item.url) : null;
              return (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="font-semibold break-words text-ink">{item.title}</p>
                  {item.price_text ? <p className="mt-0.5 text-sm text-muted">{item.price_text}</p> : null}
                  {item.comment ? <p className="mt-1 text-sm break-words whitespace-pre-wrap text-muted">{item.comment}</p> : null}
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-block text-sm font-semibold text-pine underline">
                      {t("gift.link")} ↗
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted">{t("gift.wishlistEmpty")}</p>
        )}
      </Card>

      {wishlist?.do_not_gift ? (
        <Card>
          <p className="mb-1 text-sm text-muted">{t("gift.doNotGift")}</p>
          <p className="break-words whitespace-pre-wrap text-ink">{wishlist.do_not_gift}</p>
        </Card>
      ) : null}

      {wishlist?.sizes ? (
        <Card>
          <p className="mb-1 text-sm text-muted">{t("gift.sizes")}</p>
          <p className="break-words whitespace-pre-wrap text-ink">{wishlist.sizes}</p>
        </Card>
      ) : null}
    </>
  );
}
