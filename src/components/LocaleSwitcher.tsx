"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/i18n/actions";
import { locales, type Locale } from "@/i18n/config";
import { cn } from "./ui/cn";

const short: Record<Locale, string> = { ru: "RU", kk: "KZ", en: "EN" };

export function LocaleSwitcher({ className }: { className?: string }) {
  const t = useTranslations("locale");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (locale: Locale) => {
    if (locale === current || pending) return;
    startTransition(async () => {
      const result = await setLocale(locale);
      if (result.ok) router.refresh();
    });
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("label")}
      aria-busy={pending || undefined}
      className={cn("inline-flex rounded-full bg-night-raised p-1 ring-1 ring-wire", className)}
    >
      {locales.map((locale) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t(locale)}
            lang={locale}
            onClick={() => choose(locale)}
            className={cn(
              "min-h-10 min-w-10 rounded-full px-2 text-sm sm:min-w-12 sm:px-3 font-semibold transition-colors duration-200",
              active ? "bg-amber text-amber-ink" : "text-frost hover:text-snow",
              pending && !active && "opacity-60",
            )}
          >
            {short[locale]}
          </button>
        );
      })}
    </div>
  );
}
