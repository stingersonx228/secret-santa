import type { Metadata } from "next";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { WoodTitle } from "@/components/WoodTitle";
import { JoinByCode } from "@/components/groups/JoinByCode";
import { SandboxButton } from "@/components/groups/SandboxButton";
import { GiftIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("groups"))("title") };
}

export default async function GroupsPage() {
  const { supabase } = await requireUser("/groups");
  const { data: groups, error } = await supabase.rpc("get_my_groups");
  const t = await getTranslations("groups");
  const format = await getFormatter();
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });

  return (
    <>
      <AppHeader />
      <main className="app-rise mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-4 pb-16 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <WoodTitle>{t("title")}</WoodTitle>
          <Link href="/groups/new" className={buttonClasses("primary")}>{t("create")}</Link>
        </div>
        <SandboxButton />

        {error ? (
          <StateMessage tone="error" title={t("loadFailed")} />
        ) : groups && groups.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {groups.map((g) => (
              <li key={g.group_id}>
                <Link href={`/groups/${g.group_id}`} className="block h-full rounded-(--radius-card) focus-visible:outline-2 focus-visible:outline-pine">
                  <Card className="flex h-full flex-col gap-2 transition-shadow hover:shadow-lift">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-xl font-bold text-pine">{g.name}</h2>
                      <span className={g.status === "drawn" ? "rounded-full bg-gold-soft px-2.5 py-1 text-xs font-semibold text-gold-text" : "rounded-full bg-pine-soft px-2.5 py-1 text-xs font-semibold text-pine"}>
                        {g.status === "drawn" ? t("statusDrawn") : t("statusOpen")}
                      </span>
                    </div>
                    <p className="text-sm text-muted">
                      {t("membersCount", { count: g.member_count })} · {g.my_role === "organizer" ? t("roleOrganizer") : t("roleParticipant")}
                    </p>
                    <p className="text-sm text-muted">
                      {g.status === "drawn" ? t("exchangeOn", { date: date(g.exchange_at) }) : t("drawOn", { date: date(g.draw_at) })}
                    </p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Card>
            <StateMessage icon={<GiftIcon className="size-6" />} title={t("emptyTitle")} text={t("emptyText")} />
          </Card>
        )}

        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-ink">{t("joinTitle")}</h2>
          <JoinByCode />
        </Card>
      </main>
    </>
  );
}
