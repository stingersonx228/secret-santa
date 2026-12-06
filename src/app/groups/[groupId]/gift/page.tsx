import { cookies } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { BoughtToggle } from "@/components/game/BoughtToggle";
import { EnvelopeReveal } from "@/components/game/EnvelopeReveal";
import { GiftIdeas } from "@/components/game/GiftIdeas";
import { ThanksCard } from "@/components/game/ThanksCard";
import { signedThanksPhoto } from "@/lib/storage/thanksPhoto";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";
import { AlertIcon, ChatIcon, GiftIcon } from "@/components/icons";
import { WishlistItemView } from "@/components/wishlist/WishlistItemView";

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
  const [{ data: wishlist }, { data: items }, { data: groups }, { data: thanks }] = await Promise.all([
    supabase.from("wishlists").select("do_not_gift, sizes").eq("member_id", memberId).maybeSingle(),
    supabase
      .from("wishlist_items")
      .select("id, title, comment, url, price_text, image_url, price, currency, brand, specs")
      .eq("member_id", memberId)
      .order("position")
      .order("created_at"),
    supabase.rpc("get_my_groups"),
    supabase.from("thanks").select("body, photo_path, updated_at").eq("chat_id", assignment.chat_id).maybeSingle(),
  ]);
  const thanksPhoto = await signedThanksPhoto(supabase, thanks?.photo_path ?? null, thanks?.updated_at);
  const group = groups?.find((g) => g.group_id === groupId);
  const budget = group ? { amount: Number(group.budget_amount), currency: group.budget_currency } : null;
  const hasItems = !!items && items.length > 0;

  // Конверт показываем, пока его не вскрыли на этом устройстве (cookie ставит сам конверт).
  const sealed = !(await cookies()).has(`env_${assignment.chat_id}`);

  const content = (
    <>
      {thanks ? <ThanksCard body={thanks.body} photoUrl={thanksPhoto} /> : null}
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
            {items.map((item) => (
              <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                <WishlistItemView item={item} budget={budget} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">{t("gift.wishlistEmpty")}</p>
        )}
      </Card>

      <GiftIdeas groupId={groupId} />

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

  return sealed ? (
    <EnvelopeReveal chatId={assignment.chat_id} name={assignment.receiver_display_name ?? "?"}>
      {content}
    </EnvelopeReveal>
  ) : (
    content
  );
}
