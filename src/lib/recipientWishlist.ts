import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "../../supabase/database.types";

// Вишлист получателя приходит из RPC get_recipient_wishlist: без member_id и других id людей
// (в «Двойной тайне» прямой select по wishlists/wishlist_items дарителю закрыт RLS).
const itemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  comment: z.string().nullable(),
  url: z.string().nullable(),
  price_text: z.string().nullable(),
  image_url: z.string().nullable(),
  price: z.number().nullable(),
  currency: z.string().nullable(),
  brand: z.string().nullable(),
  specs: z.unknown(),
});

export type RecipientWishlist = { doNotGift: string; sizes: string; items: z.infer<typeof itemSchema>[] };

export async function getRecipientWishlist(supabase: SupabaseClient<Database>, groupId: string): Promise<RecipientWishlist | null> {
  const { data, error } = await supabase.rpc("get_recipient_wishlist", { p_group_id: groupId });
  const row = data?.[0];
  if (error || !row) return null;
  const items = z.array(itemSchema).safeParse(row.items);
  return { doNotGift: row.do_not_gift, sizes: row.sizes, items: items.success ? items.data : [] };
}
