import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { z } from "zod";
import { cn } from "@/components/ui/cn";
import { isOwnWishlistImage } from "@/lib/storage/wishlistImage";
import { specSchema } from "@/lib/unfurl/parse";

export type WishlistItemData = {
  title: string;
  url: string | null;
  comment: string | null;
  price_text: string | null;
  image_url: string | null;
  price: number | null;
  currency: string | null;
  brand: string | null;
  specs: unknown;
};

export type Budget = { amount: number; currency: string };

const specsSchema = z.array(specSchema).max(6);

/** Только http(s): ссылку пишет участник, javascript: в href недопустим. */
function safeHref(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Карточка идеи из вишлиста: фото, название, бренд, цена со значком бюджета, характеристики, ссылка. */
export function WishlistItemView({ item, budget, action, className }: { item: WishlistItemData; budget?: Budget | null; action?: ReactNode; className?: string }) {
  const t = useTranslations("wishlist");
  const format = useFormatter();
  const specs = specsSchema.safeParse(item.specs ?? []).data ?? [];
  const href = safeHref(item.url);
  const money = (value: number, currency: string) => format.number(value, { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: value % 1 ? 2 : 0 });
  const priceLabel = item.price !== null && item.currency ? money(item.price, item.currency) : item.price_text;
  // Сравниваем с бюджетом только в одной валюте: курсы мы не выдумываем.
  const comparable = item.price !== null && item.currency !== null && budget && budget.currency === item.currency;
  const over = comparable ? item.price! - budget.amount : 0;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-start gap-3">
        {isOwnWishlistImage(item.image_url) ? (
          // eslint-disable-next-line @next/next/no-img-element -- фото с сайта магазина, домены заранее неизвестны
          <img
            src={item.image_url!}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="size-16 shrink-0 rounded-xl bg-snow object-contain p-1 ring-1 ring-wire sm:size-20"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words text-ink">{item.title}</p>
          {item.brand ? <p className="text-sm text-muted">{item.brand}</p> : null}
          {priceLabel || comparable ? (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {priceLabel ? <span className="text-sm font-semibold text-snow">{priceLabel}</span> : null}
              {comparable ? (
                <span className={cn("rounded-lg px-2 py-0.5 text-xs font-semibold", over <= 0 ? "bg-mint/15 text-mint" : "bg-coral/15 text-coral")}>
                  {over <= 0 ? t("withinBudget") : t("overBudget", { amount: money(over, budget.currency) })}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
        {action}
      </div>
      {/* Характеристики, комментарий и ссылка на всю ширину: в колонке у фото им тесно на телефоне. */}
      {specs.length > 0 ? (
        <dl className="flex flex-wrap gap-1.5 text-xs">
          {specs.map((spec) => (
            <div key={spec.name} className="flex gap-1 rounded-lg bg-night-high px-2 py-1 text-frost">
              <dt>{spec.name}:</dt>
              <dd className="text-snow">{spec.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {item.comment ? <p className="text-sm break-words whitespace-pre-wrap text-muted">{item.comment}</p> : null}
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-sm font-semibold text-pine underline">
          {new URL(href).hostname.replace(/^www\./, "")} ↗
        </a>
      ) : null}
    </div>
  );
}
