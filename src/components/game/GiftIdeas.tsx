"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Reindeer } from "@/components/game/Reindeer";
import { ideaSchema } from "@/lib/ai/giftIdeas";
import { buildShopLinks } from "@/lib/shopLinks";

/** «Найти на Kaspi · Wildberries · Ozon»: поиск идеи на маркетплейсах. Ссылки строятся здесь, на клиенте. */
function ShopLinks({ title }: { title: string }) {
  const t = useTranslations("game");
  const links = buildShopLinks(title);
  if (links.length === 0) return null;
  return (
    <p className="mt-0.5 -mb-2 -ml-1.5 flex flex-wrap items-center text-xs sm:mb-0">
      <span aria-hidden className="pl-1.5 pr-0.5 text-muted">{t("ideas.shopFind")}</span>
      {links.map((link, i) => (
        <span key={link.shop} className="inline-flex items-center">
          {i > 0 ? <span aria-hidden className="text-muted">·</span> : null}
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            aria-label={t("ideas.shopLinkLabel", { title: title.trim(), shop: link.label })}
            className="rounded-md px-1.5 py-3 font-semibold text-amber underline-offset-4 transition-colors hover:text-snow hover:underline focus-visible:text-snow focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-amber sm:py-1.5"
          >
            {link.label}
          </a>
        </span>
      ))}
    </p>
  );
}

const responseSchema =z.object({ source: z.enum(["ai", "fallback"]), ideas: z.array(ideaSchema) });

/** «Подсказать идеи»: идеи подарка по вишлисту и бюджету получателя. Имена в модель не уходят. */
export function GiftIdeas({ groupId }: { groupId: string }) {
  const t = useTranslations("game");
  const [state, setState] = useState<{ pending: boolean; error: string | null; data: z.infer<typeof responseSchema> | null }>({
    pending: false,
    error: null,
    data: null,
  });

  const load = async () => {
    setState((s) => ({ ...s, pending: true, error: null }));
    try {
      const res = await fetch("/api/gift-ideas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groupId }) });
      const parsed = responseSchema.safeParse(await res.json().catch(() => null));
      if (!res.ok || !parsed.success) {
        setState({ pending: false, data: null, error: res.status === 429 ? t("ideas.rateLimited") : t("ideas.failed") });
        return;
      }
      setState({ pending: false, error: null, data: parsed.data });
    } catch {
      setState({ pending: false, data: null, error: t("ideas.failed") });
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="relative grid size-16 shrink-0 place-items-center rounded-full bg-night-high ring-1 ring-wire-strong shadow-[0_0_24px_-6px_rgb(255_90_79/0.55)]">
          <Reindeer thinking={state.pending} className="size-14" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink">{t("ideas.title")}</h2>
          <p className="text-sm text-muted">{t("ideas.lead")}</p>
        </div>
      </div>
      {state.pending ? (
        <p role="status" className="self-start rounded-2xl rounded-tl-sm bg-night-high px-3 py-2 text-sm text-frost ring-1 ring-wire">
          {t("ideas.thinking")}
        </p>
      ) : null}
      <AnimatePresence initial={false}>
        {state.data ? (
          <motion.div
            key={state.data.ideas.map((i) => i.title).join("|")}
            className="flex flex-col gap-2"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="self-start rounded-2xl rounded-tl-sm bg-night-high px-3 py-2 text-sm font-semibold text-snow ring-1 ring-wire">
              {t("ideas.intro")}
            </p>
            <ol className="flex flex-col gap-2">
            {state.data.ideas.map((idea, i) => (
              <li key={`${i}-${idea.title}`} className="flex gap-3 rounded-xl bg-night-high/60 p-3 ring-1 ring-wire">
                <span aria-hidden className="font-display text-lg font-bold text-amber">{i + 1}</span>
                <div className="min-w-0">
                  <p className="font-semibold break-words text-snow">{idea.title}</p>
                  <p className="text-sm text-frost">{idea.why}</p>
                  {idea.price ? <p className="mt-0.5 text-xs font-semibold text-mint">{idea.price}</p> : null}
                  <ShopLinks title={idea.title} />
                </div>
              </li>
            ))}
            </ol>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {state.data ? <p className="text-xs text-muted">{state.data.source === "ai" ? t("ideas.sourceAi") : t("ideas.sourceFallback")}</p> : null}
      {state.error ? <p role="alert" className="text-sm text-coral">{state.error}</p> : null}
      <Button variant="secondary" loading={state.pending} loadingLabel={t("ideas.loading")} onClick={load}>
        {state.data ? t("ideas.again") : t("ideas.cta")}
      </Button>
    </Card>
  );
}
