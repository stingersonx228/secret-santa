"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type KeyboardEvent } from "react";
import { setLocale } from "@/i18n/actions";
import { locales, type Locale } from "@/i18n/config";
import { cn } from "./ui/cn";

const short: Record<Locale, string> = { ru: "RU", kk: "KZ", en: "EN" };

export function LocaleSwitcher({ className }: { className?: string }) {
  const t = useTranslations("locale");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  // Радиогруппа по стандарту: в обходе Tab одна кнопка, выбор стрелками.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    // Шаг от кнопки в фокусе, а не от текущего языка: пока прошлый выбор применяется, current ещё старый.
    const focused = buttons.current.findIndex((b) => b === document.activeElement);
    const from = focused === -1 ? locales.indexOf(current as Locale) : focused;
    const index = (from + step + locales.length) % locales.length;
    buttons.current[index]?.focus();
    choose(locales[index]);
  };

  const choose = (locale: Locale) => {
    if (locale === current) return;
    startTransition(async () => {
      // Ошибка серверного действия внутри перехода уходила в ближайший error boundary и роняла страницу.
      const result = await setLocale(locale).catch(() => ({ ok: false }));
      if (result.ok) router.refresh();
    });
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("label")}
      aria-busy={pending || undefined}
      onKeyDown={onKeyDown}
      className={cn("inline-flex rounded-full bg-night-raised p-1 ring-1 ring-wire", className)}
    >
      {locales.map((locale, index) => {
        const active = locale === current;
        return (
          <button
            key={locale}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            tabIndex={active ? 0 : -1}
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
