import { getTranslations } from "next-intl/server";
import { StateMessage } from "@/components/ui/StateMessage";
import { ChatPanel } from "@/components/game/ChatPanel";
import { requireUser } from "@/lib/auth";
import { AlertIcon } from "@/components/icons";

const PAGE = 50;

export default async function ChatPage({ params }: PageProps<"/groups/[groupId]/chat/[chatId]">) {
  const { groupId, chatId } = await params;
  const { supabase } = await requireUser(`/groups/${groupId}/chat/${chatId}`);
  const te = await getTranslations("errors");

  // Роль определяем по своим чатам, а не по догадке: чужой chatId → «не найдено».
  const [{ data: assignRows }, { data: santaRows }] = await Promise.all([
    supabase.rpc("get_my_assignment", { p_group_id: groupId }),
    supabase.rpc("get_santa_chat", { p_group_id: groupId }),
  ]);
  const assignment = assignRows?.[0];
  const santaChat = santaRows?.[0];
  const myRole = assignment?.chat_id === chatId ? "santa" : santaChat?.chat_id === chatId ? "recipient" : null;
  if (!myRole) return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te("NOT_FOUND")} />;

  // Последние PAGE сообщений, в хронологическом порядке.
  const { data: latest, error } = await supabase
    .from("messages")
    .select("id, chat_id, author_role, body, client_id, created_at")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (error) return <StateMessage tone="error" icon={<AlertIcon className="size-7" />} title={te("UNKNOWN")} />;

  await supabase.rpc("mark_chat_read", { p_chat_id: chatId });

  return (
    <ChatPanel
      chatId={chatId}
      groupId={groupId}
      myRole={myRole}
      peerName={myRole === "santa" ? assignment?.receiver_display_name ?? null : null}
      peerHidden={myRole === "santa" && !!assignment?.recipient_hidden}
      initialMessages={(latest ?? []).reverse()}
    />
  );
}
