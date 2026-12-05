import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { ReceivedToggle } from "@/components/game/ReceivedToggle";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";

export default async function SantaPage({ params }: PageProps<"/groups/[groupId]/santa">) {
  const { groupId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/santa`);
  const t = await getTranslations("game");
  const te = await getTranslations("errors");

  const { data: chatRows, error } = await supabase.rpc("get_santa_chat", { p_group_id: groupId });
  if (error) return <StateMessage tone="error" icon="!" title={te(errorCode(error))} />;

  const chat = chatRows?.[0];
  if (!chat) return <StateMessage icon="🎅" title={t("santa.noDrawTitle")} text={t("santa.noDrawText")} />;
  if (chat.santa_left) return <StateMessage icon="💔" title={t("santa.leftTitle")} text={t("santa.leftText")} />;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-16 place-items-center rounded-full bg-berry-soft text-3xl">🎅</span>
        <div>
          <p className="text-sm text-muted">{t("santa.from")}</p>
          <p className="font-display text-2xl font-bold text-ink">{t("santa.secretSanta")}</p>
        </div>
      </div>
      <ReceivedToggle groupId={groupId} received={chat.received} />
      <Link href={`/groups/${groupId}/chat/${chat.chat_id}`} className={buttonClasses("secondary")}>
        💬 {t("santa.openChat")}
      </Link>
    </Card>
  );
}
