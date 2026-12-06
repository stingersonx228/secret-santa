import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { WoodTitle } from "@/components/WoodTitle";
import { AlertIcon, BellIcon } from "@/components/icons";
import { MarkAllRead } from "@/components/notifications/MarkAllRead";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { cn } from "@/components/ui/cn";
import { requireUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("notifications"))("title") };
}

/**
 * Лента уведомлений (контракт §4.1). Текст собираем по типу уведомления на языке интерфейса: в базе он сохранён
 * на языке профиля в момент события, и после смены языка лента была бы смешанной (нашёл QA 06.12).
 */
export default async function NotificationsPage() {
  const { supabase } = await requireUser("/notifications");
  const t = await getTranslations("notifications");
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const { data: items, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, group_id, created_at, read_at")
    .order("created_at", { ascending: false })
    .limit(30);
  const unread = (items ?? []).filter((n) => !n.read_at).length;
  const { data: groups } = await supabase.rpc("get_my_groups");
  const groupNames = new Map((groups ?? []).map((g) => [g.group_id, g.name]));
  const text = (n: { kind: string; title: string; body: string; group_id: string | null }) => {
    const key = `kinds.${n.kind}` as "kinds.draw_done";
    const group = n.group_id ? groupNames.get(n.group_id) : undefined;
    if (!t.has(`${key}.title`) || group === undefined) return { title: n.title, body: n.body };
    return { title: t(`${key}.title`), body: t(`${key}.body`, { group }) };
  };

  return (
    <>
      <AppHeader />
      <main className="app-rise mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 pt-4 pb-16">
        <div><WoodTitle>{t("title")}</WoodTitle></div>
        {error ? (
          <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={tc("errorTitle")} text={tc("errorText")} />
        ) : !items?.length ? (
          <StateMessage icon={<BellIcon className="size-7" />} title={t("emptyTitle")} text={t("emptyText")} />
        ) : (
          <>
            {unread > 0 ? <MarkAllRead /> : null}
            <ul className="flex flex-col gap-3">
              {items.map((n) => {
                const view = text(n);
                const body = (
                  <Card className={cn("flex flex-col gap-1", !n.read_at && "ring-amber/50")}>
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold break-words text-ink">
                        {!n.read_at ? <span aria-label={t("unread")} className="mr-2 inline-block size-2 rounded-full bg-amber align-middle" /> : null}
                        {view.title}
                      </p>
                      <time dateTime={n.created_at} className="shrink-0 text-xs text-muted">
                        {format.relativeTime(new Date(n.created_at))}
                      </time>
                    </div>
                    {view.body ? <p className="break-words text-muted">{view.body}</p> : null}
                  </Card>
                );
                return (
                  <li key={n.id}>
                    {/* Обычная ссылка без предзагрузки: переход отмечает уведомление прочитанным. */}
                    {n.link ? (
                      <a href={`/notifications/${n.id}`} className="block rounded-(--radius-card) transition-transform hover:-translate-y-0.5">
                        {body}
                      </a>
                    ) : body}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </main>
    </>
  );
}
