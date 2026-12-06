import type { NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimited } from "@/lib/rateLimit";
import { unfurl, UnfurlError } from "@/lib/unfurl";
import { IMAGE_TYPES, safeFetch } from "@/lib/unfurl/net";

// Бонус 2 «Товар по ссылке» (контракт §4.2). Сервер скачивает страницу товара и возвращает карточку.
// В базу ничего не пишет: участник видит карточку, правит и сохраняет её сам через свои RLS-политики.
// Картинку товара сервер скачивает и кладёт в Storage, в папку участника: иначе браузер дарителя ходил бы
// на чужой сервер, и получатель, подставив свою картинку, видел бы IP и время, когда Санта открыл вишлист.

const bodySchema = z.object({ url: z.string().trim().min(1).max(2000) });

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Не больше 20 запросов за 10 минут на пользователя. Основной счётчик в базе (rateLimited), этот,
// в памяти инстанса, страхует на случай сбоя RPC.
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 20;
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
  if (!body.success) return json(400, { error: "VALIDATION_FAILED", details: "url" });
  if (await rateLimited(supabase, "unfurl", () => limited(user.id))) return json(429, { error: "RATE_LIMITED" });

  try {
    const item = await unfurl(body.data.url);
    return json(200, { item: { ...item, image_url: item.image_url ? await mirrorImage(supabase, user.id, item.image_url) : null } });
  } catch (error) {
    const reason = error instanceof UnfurlError ? error.reason : "unexpected";
    if (!(error instanceof UnfurlError)) console.error("unfurl: unexpected error", error);
    return json(422, { error: "UNFURL_FAILED", reason });
  }
}

/** Копия картинки в публичном бакете wishlist под случайным именем; не получилось — карточка без фото. */
async function mirrorImage(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, imageUrl: string): Promise<string | null> {
  try {
    const image = await safeFetch(imageUrl, "image");
    const type = image.contentType.split(";")[0].trim().toLowerCase();
    const path = `${userId}/${crypto.randomUUID()}.${IMAGE_TYPES[type]}`;
    const { error } = await supabase.storage.from("wishlist").upload(path, image.body, { contentType: type, upsert: false });
    if (error) {
      console.error("unfurl: image upload failed", error.message);
      return null;
    }
    return supabase.storage.from("wishlist").getPublicUrl(path).data.publicUrl;
  } catch {
    return null;
  }
}
