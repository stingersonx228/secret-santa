import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { safeNext } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.uuid();

/**
 * Открыть уведомление: отметить прочитанным и перейти туда, куда оно ведёт (чат, «Кому я дарю», группа).
 * Раньше клик вёл на страницу группы, а счётчик колокольчика не уменьшался (нашёл QA 06.12).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const back = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl.origin), 303);
  if (!idSchema.safeParse(id).success) return back("/notifications");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return back(`/login?next=${encodeURIComponent("/notifications")}`);

  const { data } = await supabase.from("notifications").select("link").eq("id", id).maybeSingle();
  await supabase.rpc("mark_notifications_read", { p_ids: [id] });
  return back(safeNext(data?.link, "/notifications"));
}
