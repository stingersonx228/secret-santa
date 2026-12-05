import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { ReceivedToggle } from "@/components/game/ReceivedToggle";

export default async function SantaPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const t = await getTranslations("game");

  const { data: chatRows } = await supabase.rpc("get_santa_chat", { p_group_id: groupId });
  const chat = chatRows?.[0];

  if (!chat) {
    return (
      <StateMessage icon="🎅" title={t("santa.noDrawTitle")} text={t("santa.noDrawText")} />
    );
  }

  if (chat.santa_left) {
    return (
      <StateMessage icon="💔" title={t("santa.leftTitle")} text={t("santa.leftText")} />
    );
  }

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="size-12 rounded-full bg-berry-soft flex items-center justify-center text-2xl">
            🎅
          </div>
          <div>
            <p className="text-xs text-muted uppercase tracking-wide">{t("santa.from")}</p>
            <p className="font-display text-xl font-bold">{t("santa.secretSanta")}</p>
          </div>
        </div>

        <ReceivedToggle groupId={groupId} received={chat.received} />

        <Link
          href={`/groups/${groupId}/chat/${chat.chat_id}`}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-(--radius-control) border border-line py-2.5 text-sm font-semibold text-pine hover:bg-pine-soft transition-colors"
        >
          💬 {t("santa.openChat")}
        </Link>
      </Card>
    </div>
  );
}
