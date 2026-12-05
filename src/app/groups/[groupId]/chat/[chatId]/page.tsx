import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ChatPanel } from "@/components/game/ChatPanel";

export default async function ChatPage({
  params,
}: {
  params: Promise<{ groupId: string; chatId: string }>;
}) {
  const { groupId, chatId } = await params;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: messages } = await supabase
    .from("messages")
    .select("id, chat_id, author_role, body, client_id, created_at")
    .eq("chat_id", chatId)
    .order("created_at")
    .limit(50);

  // Определяем роль текущего пользователя: проверяем get_my_assignment
  const { data: assignRows } = await supabase.rpc("get_my_assignment", { p_group_id: groupId });
  const assignment = assignRows?.[0];
  const myRole: "santa" | "recipient" = assignment?.chat_id === chatId ? "santa" : "recipient";

  await supabase.rpc("mark_chat_read", { p_chat_id: chatId });

  return (
    <ChatPanel
      chatId={chatId}
      groupId={groupId}
      myRole={myRole}
      initialMessages={messages ?? []}
    />
  );
}
