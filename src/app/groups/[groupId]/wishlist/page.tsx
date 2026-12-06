import { getTranslations } from "next-intl/server";
import { DeliveryPointForm } from "@/components/delivery/DeliveryPointForm";
import { WishlistEditor } from "@/components/wishlist/WishlistEditor";
import { requireUser } from "@/lib/auth";

export default async function WishlistPage({ params }: PageProps<"/groups/[groupId]/wishlist">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/wishlist`);
  const { data: memberId } = await supabase.rpc("get_my_member_id", { p_group_id: groupId });
  if (!memberId) return null;
  const [{ data: wishlist }, { data: items }, { data: groups }, { data: pointRows }, { data: groupRow }] = await Promise.all([
    supabase.from("wishlists").select("do_not_gift, sizes").eq("member_id", memberId).maybeSingle(),
    supabase.from("wishlist_items").select("id, title, url, comment, price_text, image_url, price, currency, brand, specs").eq("member_id", memberId).order("position").order("created_at"),
    supabase.rpc("get_my_groups"),
    supabase.rpc("get_my_delivery_point", { p_group_id: groupId }),
    supabase.from("groups").select("hide_recipient").eq("id", groupId).maybeSingle(),
  ]);
  const group = groups?.find((g) => g.group_id === groupId);
  const budget = group ? { amount: Number(group.budget_amount), currency: group.budget_currency } : null;
  const t = await getTranslations("wishlist");
  return (
    <>
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>
      <WishlistEditor memberId={memberId} doNotGift={wishlist?.do_not_gift ?? ""} sizes={wishlist?.sizes ?? ""} items={items ?? []} budget={budget} />
      <DeliveryPointForm groupId={groupId} initialPoint={pointRows?.[0]?.point ?? null} recipientHidden={groupRow?.hide_recipient ?? false} />
    </>
  );
}
