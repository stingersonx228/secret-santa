"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Props = {
  /** Имя бота без @ (серверная переменная TELEGRAM_BOT_USERNAME). */
  botUsername: string;
  linked: boolean;
};

const LINK_TTL_MS = 15 * 60_000;
const POLL_MS = 3000;

/** Подключение уведомлений в Telegram (контракт §4.2): одноразовая ссылка t.me/<бот>?start=<токен>. */
export function TelegramLink({ botUsername, linked }: Props) {
  const t = useTranslations("profile");
  const errorText = useErrorText();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [pending, setPending] = useState<"link" | "unlink" | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Пока ссылка жива, ждём, когда бот привяжет чат, и обновляем страницу.
  useEffect(() => {
    if (!url || linked) return;
    const supabase = createClient();
    const started = Date.now();
    const timer = setInterval(async () => {
      if (Date.now() - started > LINK_TTL_MS) {
        clearInterval(timer);
        setUrl(null);
        return;
      }
      const { data } = await supabase.from("telegram_links").select("linked_at").maybeSingle();
      if (data) {
        clearInterval(timer);
        setUrl(null);
        router.refresh();
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [url, linked, router]);

  const connect = async () => {
    setError(null);
    setPending("link");
    const { data, error: err } = await createClient().rpc("telegram_link_token");
    setPending(null);
    if (err || !data) return setError(errorText(err));
    setUrl(`https://t.me/${botUsername}?start=${data}`);
  };

  const disconnect = async () => {
    setError(null);
    setPending("unlink");
    const { error: err } = await createClient().rpc("telegram_unlink");
    setPending(null);
    if (err) return setError(errorText(err));
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-bold text-snow">{t("telegramTitle")}</h2>
      {linked ? (
        <>
          <p className="text-muted">{t("telegramLinked")}</p>
          <Button variant="secondary" className="self-start" loading={pending === "unlink"} onClick={disconnect}>
            {t("telegramDisconnect")}
          </Button>
        </>
      ) : url ? (
        <>
          <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClasses("primary", "md", "self-start")}>
            {t("telegramOpen")}
          </a>
          <p role="status" className="text-sm text-muted">{t("telegramWaiting")}</p>
        </>
      ) : (
        <>
          <p className="text-muted">{t("telegramText")}</p>
          <Button className="self-start" loading={pending === "link"} onClick={connect}>{t("telegramConnect")}</Button>
        </>
      )}
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
