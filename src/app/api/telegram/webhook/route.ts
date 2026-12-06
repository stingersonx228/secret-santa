import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { z } from "zod";

import type { Database } from "../../../../../supabase/database.types";
import { errorCode } from "@/lib/errors";
import { buildReply, type ReplyKey } from "@/lib/telegram/reply";
import { parseUpdate } from "@/lib/telegram/update";

// Вебхук Telegram-бота (контракт §4.2). Telegram шлёт заголовок X-Telegram-Bot-Api-Secret-Token,
// заданный в setWebhook; без него запрос отклоняем. В базу ходим анонимным ключом: RPC telegram_link
// и telegram_unlink_chat сами сверяют тот же секрет с Vault, а привязка ещё и требует одноразовый токен.

export const dynamic = "force-dynamic";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  // Telegram разрешает в секрете только A-Z, a-z, 0-9, _ и -.
  TELEGRAM_WEBHOOK_SECRET: z.string().regex(/^[A-Za-z0-9_-]{16,256}$/),
  NEXT_PUBLIC_SITE_URL: z.string().optional(),
});

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Сравнение без утечки по времени: хеши одинаковой длины. */
function sameSecret(got: string, expected: string): boolean {
  const a = createHash("sha256").update(got).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const env = envSchema.safeParse(process.env);
  if (!env.success) return json(503, { error: "TELEGRAM_DISABLED" });
  const { TELEGRAM_WEBHOOK_SECRET: secret, NEXT_PUBLIC_SITE_URL: site } = env.data;

  if (!sameSecret(request.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) {
    return json(401, { error: "FORBIDDEN" });
  }

  const update = parseUpdate(await request.json().catch(() => null));
  // Чужие апдейты подтверждаем 200, иначе Telegram будет слать их повторно.
  if (!update) return json(200, { ok: true });
  const { chatId, locale, command } = update;
  const reply = (lang: string, key: ReplyKey) => json(200, buildReply(chatId, lang, key, site));

  if (command.kind === "help" || (command.kind === "start" && !command.token)) return reply(locale, "welcome");
  if (command.kind === "bad_token") return reply(locale, "linkFailed");
  // Дальше остаются только «/start <токен>» и «/stop».

  const supabase = createClient<Database>(env.data.NEXT_PUBLIC_SUPABASE_URL, env.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (command.kind === "start" && command.token) {
    const { data, error } = await supabase.rpc("telegram_link", { p_secret: secret, p_token: command.token, p_chat_id: chatId });
    if (!error) return reply(data, "linked");
    const code = errorCode(error);
    if (code === "NOT_FOUND" || code === "VALIDATION_FAILED") return reply(locale, "linkFailed");
    console.error("telegram link failed", { code, message: error.message, details: error.details });
    return reply(locale, "failed");
  }

  const { data, error } = await supabase.rpc("telegram_unlink_chat", { p_secret: secret, p_chat_id: chatId });
  if (error) {
    console.error("telegram unlink failed", { code: errorCode(error), message: error.message, details: error.details });
    return reply(locale, "failed");
  }
  return data ? reply(data, "stopped") : reply(locale, "notLinked");
}
