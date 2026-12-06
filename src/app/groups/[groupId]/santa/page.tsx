import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { ReceivedToggle } from "@/components/game/ReceivedToggle";
import { ThanksForm } from "@/components/game/ThanksForm";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";
import { signedThanksPhoto } from "@/lib/storage/thanksPhoto";
import { AlertIcon, ChatIcon, HeartCrackIcon, SantaHatIcon } from "@/components/icons";

export default async function SantaPage({ params }: PageProps<"/groups/[groupId]/santa">) {
  const { groupId } = await params;
  const { supabase, user } = await requireUser(`/groups/${groupId}/santa`);
  const t = await getTranslations("game");
  const te = await getTranslations("errors");

  const { data: chatRows, error } = await supabase.rpc("get_santa_chat", { p_group_id: groupId });
  if (error) return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te(errorCode(error))} />;

  const chat = chatRows?.[0];
  if (!chat) return <StateMessage icon={<SantaHatIcon className="size-6" />} title={t("santa.noDrawTitle")} text={t("santa.noDrawText")} />;
  if (chat.santa_left) return <StateMessage icon={<HeartCrackIcon className="size-6" />} title={t("santa.leftTitle")} text={t("santa.leftText")} />;

  const { data: thanks } = await supabase.from("thanks").select("body, photo_path, updated_at").eq("chat_id", chat.chat_id).maybeSingle();
  const photoUrl = await signedThanksPhoto(supabase, thanks?.photo_path ?? null, thanks?.updated_at);

  return (
    <>
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-coral/15 text-coral">
          <SantaHatIcon className="size-8" />
        </span>
        <div>
          <p className="text-sm text-muted">{t("santa.from")}</p>
          <p className="font-display text-2xl font-bold text-ink">{t("santa.secretSanta")}</p>
        </div>
      </div>
      <ReceivedToggle groupId={groupId} received={chat.received} />
      <Link href={`/groups/${groupId}/chat/${chat.chat_id}`} className={buttonClasses("secondary")}>
        <ChatIcon aria-hidden className="size-5" />
        {t("santa.openChat")}
      </Link>
    </Card>
    <ThanksForm chatId={chat.chat_id} userId={user.id} initialBody={thanks?.body ?? null} initialPhotoUrl={photoUrl} />
    </>
  );
}
