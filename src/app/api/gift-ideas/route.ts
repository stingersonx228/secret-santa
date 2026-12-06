import { getLocale } from "next-intl/server";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { aiGiftIdeas, fallbackGiftIdeas, type IdeaInput } from "@/lib/ai/giftIdeas";
import { getRecipientWishlist } from "@/lib/recipientWishlist";
import { createClient } from "@/lib/supabase/server";
import { rateLimited } from "@/lib/rateLimit";

// «Подсказать идеи» на экране «Кому я дарю». Вишлист получателя читается с токеном дарителя через
// get_recipient_wishlist: сервер видит ровно то, что даритель и так видит на экране (в «Двойной тайне» без id людей).

const bodySchema = z.object({ groupId: z.uuid() });

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Не больше 6 запросов за 10 минут на пользователя: каждый вызов модели стоит денег. Основной счётчик
// в базе (rateLimited), этот, в памяти инстанса, страхует на случай сбоя RPC.
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 6;
const hits = new Map<string, number[]>();
function limited(userId: string, now = Date.now()) {
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return true;
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return json(403, { error: "FORBIDDEN" });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json(401, { error: "NOT_AUTHENTICATED" });

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json(400, { error: "VALIDATION_FAILED", details: "groupId" });
  if (await rateLimited(supabase, "gift_ideas", () => limited(user.id))) return json(429, { error: "RATE_LIMITED" });

  const groupId = body.data.groupId;
  const [wishlist, { data: groups }] = await Promise.all([
    getRecipientWishlist(supabase, groupId),
    supabase.rpc("get_my_groups"),
  ]);
  const group = groups?.find((g) => g.group_id === groupId);
  if (!wishlist || !group) return json(404, { error: "NO_ASSIGNMENT" });

  const locale = await getLocale();
  const input: IdeaInput = {
    items: wishlist.items.slice(0, 20).map(({ title, comment, brand }) => ({ title, comment, brand })),
    doNotGift: wishlist.doNotGift,
    sizes: wishlist.sizes,
    budget: Number(group.budget_amount),
    currency: group.budget_currency,
    locale: locale === "kk" || locale === "en" ? locale : "ru",
  };
  const ai = await aiGiftIdeas(input);
  return json(200, ai ? { source: "ai", ideas: ai } : { source: "fallback", ideas: fallbackGiftIdeas(input) });
}
