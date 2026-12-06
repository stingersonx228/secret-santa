import { z } from "zod";
import { negotiateLocale, type Locale } from "@/i18n/config";

// Разбор апдейта Telegram для вебхука. Берём только личные сообщения с командами, остальное молча пропускаем.

/** Токен привязки из RPC telegram_link_token: 64 hex-символа. */
export const LINK_TOKEN_RE = /^[0-9a-f]{64}$/;

const updateSchema = z.object({
  update_id: z.number().int(),
  message: z
    .object({
      chat: z.object({ id: z.number().int(), type: z.string() }),
      from: z.object({ language_code: z.string().max(35).optional() }).optional(),
      text: z.string().max(4096).optional(),
    })
    .optional(),
});

export type BotCommand =
  | { kind: "start"; token: string | null }
  | { kind: "bad_token" }
  | { kind: "stop" }
  | { kind: "help" };

export type ParsedUpdate = { chatId: number; locale: Locale; command: BotCommand };

/** null — апдейт не для нас (не личный чат, не текст, мусор). Любой другой текст — подсказка. */
export function parseUpdate(raw: unknown): ParsedUpdate | null {
  const update = updateSchema.safeParse(raw);
  const message = update.success ? update.data.message : undefined;
  if (!message || message.chat.type !== "private" || message.chat.id <= 0 || !message.text) return null;

  // «/start@MyBot abc» в личке тоже бывает: имя бота отрезаем.
  const match = /^\/([a-z]+)(?:@\w+)?(?:\s+(\S+))?\s*$/i.exec(message.text.trim());
  const [, name = "", arg] = match ?? [];

  let command: BotCommand;
  switch (name.toLowerCase()) {
    case "start":
      if (!arg) command = { kind: "start", token: null };
      else command = LINK_TOKEN_RE.test(arg) ? { kind: "start", token: arg } : { kind: "bad_token" };
      break;
    case "stop":
      command = { kind: "stop" };
      break;
    default:
      command = { kind: "help" };
  }
  return { chatId: message.chat.id, locale: negotiateLocale(message.from?.language_code), command };
}
