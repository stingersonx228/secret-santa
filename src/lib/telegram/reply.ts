import { createTranslator } from "next-intl";
import en from "../../../messages/en.json";
import kk from "../../../messages/kk.json";
import ru from "../../../messages/ru.json";
import { isLocale, type Locale } from "@/i18n/config";

// Ответ бота прямо в теле ответа вебхука (метод sendMessage): так Next.js не нужен токен бота.

const catalogs = { ru, kk, en } as const;

export type ReplyKey = keyof typeof ru.telegram;

export type WebhookReply = {
  method: "sendMessage";
  chat_id: number;
  text: string;
  reply_markup?: { inline_keyboard: { text: string; web_app: { url: string } }[][] };
};

/** Адрес сайта для кнопки «Открыть приложение»: Telegram открывает Web App только по https. */
export function webAppUrl(siteUrl: string | undefined): string | null {
  if (!siteUrl) return null;
  try {
    const url = new URL(siteUrl);
    return url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function buildReply(chatId: number, locale: string, key: ReplyKey, siteUrl?: string): WebhookReply {
  const lang: Locale = isLocale(locale) ? locale : "ru";
  const t = createTranslator({ locale: lang, messages: catalogs[lang], namespace: "telegram" });
  const app = webAppUrl(siteUrl);
  return {
    method: "sendMessage",
    chat_id: chatId,
    text: t(key),
    ...(app ? { reply_markup: { inline_keyboard: [[{ text: t("openApp"), web_app: { url: app } }]] } } : {}),
  };
}
