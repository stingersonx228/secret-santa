import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../../../supabase/database.types";

// Пинг против засыпания бесплатного Supabase (контракт §6): Vercel Cron дёргает раз в сутки.
// Анонимный запрос к таблице доходит до Postgres, а тот отказывает по правам (401):
// для нас это «база жива». Никаких данных эндпоинт не читает и не отдаёт.

export const dynamic = "force-dynamic";

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return json(503, { ok: false, db: "not_configured" });

  const supabase = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const started = Date.now();
  // Ответ 2xx или 401/403 (нет прав у anon) значит, что запрос дошёл до Postgres; 5xx и сбой сети — нет.
  const { status } = await supabase.from("groups").select("id").limit(1);
  const reached = status > 0 && status < 500;
  return json(reached ? 200 : 503, { ok: reached, db: reached ? "up" : "down", ms: Date.now() - started });
}
