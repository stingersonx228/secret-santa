"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "../../../supabase/database.types";

type Message = Database["public"]["Tables"]["messages"]["Row"];

type Props = {
  chatId: string;
  groupId: string;
  myRole: "santa" | "recipient";
  initialMessages: Message[];
};

export function ChatPanel({ chatId, groupId, myRole, initialMessages }: Props) {
  const t = useTranslations("game");
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`chat:${chatId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
        (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id || m.client_id === msg.client_id)) return prev;
            return [...prev, msg];
          });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [chatId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    if (text.length > 2000) {
      setError(t("chat.tooLong"));
      return;
    }

    const clientId = crypto.randomUUID();
    const optimistic: Message = {
      id: clientId,
      chat_id: chatId,
      author_role: myRole,
      body: text,
      client_id: clientId,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimistic]);
    setBody("");
    setSending(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("send_message", {
        p_chat_id: chatId,
        p_body: text,
        p_client_id: clientId,
      });
      if (rpcError) {
        setMessages((prev) => prev.filter((m) => m.client_id !== clientId));
        setError(t("chat.sendFailed"));
        setBody(text);
      }
    } finally {
      setSending(false);
    }
  }

  const peerLabel = myRole === "santa" ? undefined : t("chat.secretSanta");

  return (
    <div className="flex flex-col h-[calc(100dvh-10rem)]">
      <div className="flex-1 overflow-y-auto space-y-3 pb-2">
        {messages.length === 0 && (
          <p className="text-center text-muted text-sm py-8">{t("chat.empty")}</p>
        )}
        {messages.map((msg) => {
          const isMine = msg.author_role === myRole;
          return (
            <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                  isMine
                    ? "bg-pine text-cream rounded-br-sm"
                    : "bg-paper ring-1 ring-line text-ink rounded-bl-sm"
                }`}
              >
                {!isMine && peerLabel && (
                  <p className="text-xs opacity-60 mb-1">{peerLabel}</p>
                )}
                <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                <p className={`text-xs mt-1 ${isMine ? "opacity-60 text-right" : "opacity-40"}`}>
                  {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="pt-2 border-t border-line space-y-1">
        {error && (
          <p className="text-xs text-berry text-center">{error}</p>
        )}
        <form onSubmit={send} className="flex gap-2">
          <div className="flex-1 relative">
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(e as never); }
              }}
              placeholder={t("chat.placeholder")}
              rows={1}
              maxLength={2000}
              className="w-full resize-none rounded-(--radius-control) border border-line bg-paper px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-pine/40"
              aria-label={t("chat.placeholder")}
            />
            {body.length > 1800 && (
              <span className={`absolute right-2 bottom-2 text-[10px] ${body.length >= 2000 ? "text-berry" : "text-muted"}`}>
                {2000 - body.length}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={!body.trim() || sending}
            className="rounded-(--radius-control) bg-pine px-4 text-cream disabled:opacity-40 hover:bg-pine-dark transition-colors"
            aria-label={t("chat.send")}
          >
            ➤
          </button>
        </form>
      </div>
    </div>
  );
}
