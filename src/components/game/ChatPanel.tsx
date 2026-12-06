"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "../../../supabase/database.types";
import { AlertIcon, SendIcon } from "@/components/icons";

type Row = Database["public"]["Tables"]["messages"]["Row"];
type Message = Row & { pending?: boolean; failed?: boolean };

const MAX = 2000;

type Props = {
  chatId: string;
  groupId: string;
  myRole: "santa" | "recipient";
  /** Имя получателя для дарителя; у получателя собеседник всегда «Тайный Санта». */
  peerName: string | null;
  /** «Двойная тайна»: имя получателя дарителю неизвестно до дня вручения. */
  peerHidden?: boolean;
  initialMessages: Row[];
};

/** Новое сообщение заменяет своё оптимистичное по client_id; список всегда по времени. */
function merge(list: Message[], row: Row): Message[] {
  const rest = list.filter((m) => m.id !== row.id && m.client_id !== row.client_id);
  return [...rest, row].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function ChatPanel({ chatId, groupId, myRole, peerName, peerHidden = false, initialMessages }: Props) {
  const t = useTranslations("game");
  const errorText = useErrorText();
  const format = useFormatter();
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  // Сообщения, что были на экране при открытии, стоят на месте; влетают только новые.
  const [seenAtOpen] = useState(() => new Set(initialMessages.map((m) => m.client_id ?? m.id)));
  const lastSeen = useRef(initialMessages.at(-1)?.created_at ?? null);

  // Сервер уже отметил чат прочитанным; обновляем вкладки группы, чтобы счётчик непрочитанного погас.
  useEffect(() => {
    router.refresh();
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
    const last = messages.filter((m) => !m.pending && !m.failed).at(-1);
    if (last) lastSeen.current = last.created_at;
  }, [messages]);

  // Догружаем то, что пришло, пока канал был отключён (сон телефона, смена сети).
  const catchUp = useCallback(async () => {
    let query = createClient()
      .from("messages")
      .select("id, chat_id, author_role, body, client_id, created_at")
      .eq("chat_id", chatId)
      .order("created_at");
    if (lastSeen.current) query = query.gt("created_at", lastSeen.current);
    const { data } = await query.limit(100);
    if (data?.length) setMessages((prev) => data.reduce(merge, prev));
  }, [chatId]);

  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    let live = false;
    let retry: ReturnType<typeof setTimeout> | undefined;

    // Подписка только после того, как клиент достал сессию из cookie: иначе Realtime получает join
    // без access_token, считает нас анонимом и молча не присылает ничего (нашло жюри 06.12).
    const connect = async (attempt: number) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (cancelled) return;
      await supabase.realtime.setAuth(session?.access_token ?? null);
      if (channel) await supabase.removeChannel(channel);
      if (cancelled) return;
      const reconnect = () => {
        live = false;
        clearTimeout(retry);
        retry = setTimeout(() => void connect(attempt + 1), Math.min(1000 * 2 ** attempt, 15_000));
      };
      channel = supabase
        .channel(`chat:${chatId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` },
          (payload) => {
            const row = payload.new as Row;
            setMessages((prev) => merge(prev, row));
            if (row.author_role !== myRole) void supabase.rpc("mark_chat_read", { p_chat_id: chatId });
          },
        )
        // Ошибку фильтра сервер присылает системным сообщением, а статус канала остаётся SUBSCRIBED.
        .on("system", {}, (payload: { status?: string }) => {
          if (payload.status === "ok") live = true;
          else if (payload.status === "error") reconnect();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void catchUp();
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reconnect();
        });
    };
    void connect(0);

    // Страховка: пока сервер не подтвердил подписку на сообщения, догружаем их сами каждые 3 секунды.
    const poll = setInterval(() => {
      if (!live && document.visibilityState === "visible") void catchUp();
    }, 3000);
    const onVisible = () => { if (document.visibilityState === "visible") void catchUp(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(retry);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [chatId, myRole, catchUp]);

  // Отправки идут строго по очереди: параллельные запросы приходили на сервер вразнобой,
  // и сообщения, набранные подряд, вставали в чате в другом порядке (нашёл QA 06.12).
  const sendQueue = useRef<Promise<void>>(Promise.resolve());
  // На сенсорном экране нет Shift: Enter переносит строку, отправка только кнопкой.
  const touch = useRef(false);
  useEffect(() => {
    touch.current = window.matchMedia("(pointer: coarse)").matches;
  }, []);

  function deliver(text: string, clientId: string) {
    setMessages((prev) =>
      prev.some((m) => m.client_id === clientId)
        ? prev.map((m) => (m.client_id === clientId ? { ...m, pending: true, failed: false } : m))
        : [...prev, { id: clientId, chat_id: chatId, author_role: myRole, body: text, client_id: clientId, created_at: new Date().toISOString(), pending: true }],
    );
    sendQueue.current = sendQueue.current.then(async () => {
      // Повтор с тем же client_id сервер не задвоит (контракт 3.7).
      const { data, error: rpcError } = await createClient().rpc("send_message", { p_chat_id: chatId, p_body: text, p_client_id: clientId });
      if (rpcError || !data) {
        setError(rpcError ? errorText(rpcError) : t("chat.sendFailed"));
        setMessages((prev) => prev.map((m) => (m.client_id === clientId ? { ...m, pending: false, failed: true } : m)));
        return;
      }
      setError(null);
      setMessages((prev) => merge(prev, data));
    });
    return sendQueue.current;
  }

  function send(e?: React.FormEvent) {
    e?.preventDefault();
    const text = body.trim();
    if (!text) return;
    if (text.length > MAX) return setError(t("chat.tooLong"));
    setBody("");
    setError(null);
    void deliver(text, crypto.randomUUID());
  }

  const back = `/groups/${groupId}/${myRole === "santa" ? "gift" : "santa"}`;
  const left = MAX - body.length;

  return (
    <div className="flex h-[70dvh] min-h-80 flex-col gap-3">
      <div className="flex items-center gap-3">
        <Link href={back} className="inline-flex min-h-11 items-center rounded-(--radius-control) px-2 font-semibold text-pine hover:bg-night-high">
          ← {t("chat.back")}
        </Link>
        <h2 className="truncate text-lg font-bold text-ink">
          {myRole === "santa"
            ? peerHidden ? t("chat.withHiddenRecipient") : t("chat.withRecipient", { name: peerName ?? "?" })
            : t("chat.withSanta")}
        </h2>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto rounded-(--radius-card) bg-night-raised p-3 ring-1 ring-wire" aria-live="polite">
        {messages.length === 0 ? <p className="py-8 text-center text-sm text-muted">{t("chat.empty")}</p> : null}
        {messages.map((msg) => {
          const mine = msg.author_role === myRole;
          return (
            <motion.div
              key={msg.client_id ?? msg.id}
              className={`flex ${mine ? "justify-end" : "justify-start"}`}
              initial={seenAtOpen.has(msg.client_id ?? msg.id) ? false : { x: mine ? 24 : -24, y: 8, scale: 0.94 }}
              animate={{ x: 0, y: 0, scale: 1 }}
              transition={{ type: "spring", bounce: 0.3, visualDuration: 0.4 }}
              style={{ originX: mine ? 1 : 0 }}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                  mine ? "rounded-br-sm bg-pine text-cream" : "rounded-bl-sm bg-night-high text-ink ring-1 ring-line"
                } ${msg.pending ? "opacity-60" : ""}`}
              >
                {!mine ? (
                  <p className="mb-1 text-xs opacity-70">{myRole === "recipient" ? t("chat.secretSanta") : peerName ?? t("chat.recipient")}</p>
                ) : null}
                <p className="break-words whitespace-pre-wrap">{msg.body}</p>
                {msg.failed ? (
                  <button type="button" onClick={() => void deliver(msg.body, msg.client_id ?? msg.id)} className="mt-1 text-xs font-semibold underline">
                    <AlertIcon aria-hidden className="mr-1 inline size-3.5 align-[-2px]" />
                    {t("chat.sendFailed")}
                  </button>
                ) : (
                  <p className={`mt-1 text-xs opacity-60 ${mine ? "text-right" : ""}`}>
                    {format.dateTime(new Date(msg.created_at), { hour: "2-digit", minute: "2-digit" })}
                  </p>
                )}
              </div>
            </motion.div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error ? <p role="alert" className="text-center text-sm text-berry">{error}</p> : null}

      <form onSubmit={send} className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !touch.current) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={t("chat.placeholder")}
            aria-label={t("chat.placeholder")}
            rows={2}
            maxLength={MAX}
            className="w-full resize-none rounded-(--radius-control) border border-line bg-night-raised px-4 py-3 text-base text-ink placeholder:text-ink-dim focus:ring-2 focus:ring-pine/40 focus:outline-none"
          />
          {left < 200 ? <p className="text-right text-xs text-muted">{t("chat.charsLeft", { count: left })}</p> : null}
        </div>
        <button
          type="submit"
          disabled={!body.trim()}
          aria-label={t("chat.send")}
          className="grid size-12 shrink-0 place-items-center rounded-(--radius-control) bg-pine text-cream transition-colors hover:bg-pine-dark disabled:opacity-40"
        >
          <SendIcon aria-hidden className="size-5" />
        </button>
      </form>
    </div>
  );
}
