"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SparklesIcon } from "@/components/icons";
import { ideaSchema } from "@/lib/ai/giftIdeas";

const responseSchema = z.object({ source: z.enum(["ai", "fallback"]), ideas: z.array(ideaSchema) });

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
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-amber/15 text-amber">
          <SparklesIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-ink">{t("ideas.title")}</h2>
          <p className="text-sm text-muted">{t("ideas.lead")}</p>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {state.data ? (
          <motion.ol
            key={state.data.ideas.map((i) => i.title).join("|")}
            className="flex flex-col gap-2"
            initial={{ y: 8, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {state.data.ideas.map((idea, i) => (
              <li key={`${i}-${idea.title}`} className="flex gap-3 rounded-xl bg-night-high/60 p-3 ring-1 ring-wire">
                <span aria-hidden className="font-display text-lg font-bold text-amber">{i + 1}</span>
                <div className="min-w-0">
                  <p className="font-semibold break-words text-snow">{idea.title}</p>
                  <p className="text-sm text-frost">{idea.why}</p>
                  {idea.price ? <p className="mt-0.5 text-xs font-semibold text-mint">{idea.price}</p> : null}
                </div>
              </li>
            ))}
          </motion.ol>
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
