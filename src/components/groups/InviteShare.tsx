"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function InviteShare({ code }: { code: string }) {
  const t = useTranslations("groups");
  const [copied, setCopied] = useState<"link" | "code" | null>(null);

  const copy = async (what: "link" | "code") => {
    const text = what === "link" ? `${window.location.origin}/join/${code}` : code;
    try {
      if (what === "link" && navigator.share) {
        await navigator.share({ title: t("shareTitle"), url: text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Пользователь закрыл окно «Поделиться» или буфер недоступен: код остаётся на экране.
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* aria-label на <p> читалки игнорируют: код читали одним словом. Отдельный текст для них, по буквам. */}
      <p className="font-display text-4xl font-bold tracking-[0.2em] text-pine">
        <span aria-hidden>{code}</span>
        <span className="sr-only">{t("codeAria", { code: code.split("").join(" ") })}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => copy("link")}>{copied === "link" ? t("copied") : t("shareLink")}</Button>
        <Button variant="secondary" onClick={() => copy("code")}>{copied === "code" ? t("copied") : t("copyCode")}</Button>
      </div>
      <p role="status" className="sr-only">{copied ? t("copied") : ""}</p>
    </div>
  );
}
