import { getTranslations } from "next-intl/server";
import { WishlistEditor } from "@/components/wishlist/WishlistEditor";
import { requireUser } from "@/lib/auth";

export default async function WishlistPage({ params }: PageProps<"/groups/[groupId]/wishlist">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/wishlist`);
  const { data: memberId } = await supabase.rpc("get_my_member_id", { p_group_id: groupId });
  if (!memberId) return null;
  const [{ data: wishlist }, { data: items }] = await Promise.all([
    supabase.from("wishlists").select("do_not_gift, sizes").eq("member_id", memberId).maybeSingle(),
    supabase.from("wishlist_items").select("id, title, url, comment, price_text").eq("member_id", memberId).order("position").order("created_at"),
  ]);
  const t = await getTranslations("wishlist");
  return (
    <>
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("title")}</h2>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>
      <WishlistEditor memberId={memberId} doNotGift={wishlist?.do_not_gift ?? ""} sizes={wishlist?.sizes ?? ""} items={items ?? []} />
    </>
  );
}
