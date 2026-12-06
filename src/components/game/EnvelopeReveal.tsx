"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { SantaHatIcon } from "@/components/icons";
import { Burst } from "./Burst";

type Stage = "sealed" | "opening" | "open";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Первый взгляд на свою пару: запечатанный конверт с сургучом. Вскрыл, и письмо с именем получателя
 * выезжает наружу, потом открывается обычный экран. Что конверт уже вскрыт на этом устройстве, помнит cookie,
 * поэтому сервер сразу рисует нужное и имя не мелькает до анимации.
 */
export function EnvelopeReveal({ chatId, name, kicker, lead, children }: {
  chatId: string; name: string; kicker?: string; lead?: string; children: ReactNode;
}) {
  const t = useTranslations("game");
  const [stage, setStage] = useState<Stage>("sealed");

  const open = () => {
    document.cookie = `env_${chatId}=1; path=/; max-age=31536000; samesite=lax`;
    setStage("opening");
    setTimeout(() => setStage("open"), 2600);
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {stage === "open" ? (
        <motion.div key="content" className="flex flex-col gap-6" initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, ease }}>
          {children}
        </motion.div>
      ) : (
        <motion.div key="envelope" className="flex flex-col items-center gap-8 pt-20" exit={{ y: -24, opacity: 0 }} transition={{ duration: 0.4, ease }}>
          <div className="relative aspect-[4/3] w-full max-w-sm [perspective:1200px]">
            {/* Задняя стенка конверта */}
            <div className="absolute inset-0 rounded-2xl bg-[oklch(0.42_0.13_25)] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.8)]" />
            <div
              aria-hidden
              className="absolute inset-3 rounded-xl opacity-60"
              style={{ background: "repeating-linear-gradient(135deg, oklch(0.36 0.11 25) 0 10px, oklch(0.4 0.12 25) 10px 20px)" }}
            />
            {/* Письмо с именем: спрятано в кармане, при вскрытии выезжает вверх */}
            <motion.div
              className="absolute inset-x-5 top-4 bottom-6 flex flex-col items-center justify-center gap-2 rounded-xl bg-[oklch(0.97_0.015_85)] px-4 text-center shadow-lg"
              aria-hidden={stage === "sealed"}
              initial={false}
              // Пока конверт запечатан, письма не видно вовсе: в щелях между клапаном и карманом имя просвечивало бы.
              animate={stage === "opening" ? { y: "-44%", zIndex: 25, opacity: 1 } : { y: "8%", zIndex: 10, opacity: 0 }}
              transition={{ delay: stage === "opening" ? 0.5 : 0, duration: 0.8, ease, opacity: { delay: stage === "opening" ? 0.45 : 0, duration: 0.15 } }}
            >
              <p className="text-sm font-semibold tracking-wide text-[oklch(0.45_0.06_40)]">{kicker ?? t("envelope.youGive")}</p>
              <p className="font-display text-3xl leading-tight font-extrabold break-words text-[oklch(0.3_0.08_25)]">{name}</p>
              {stage === "opening" ? <Burst count={18} radius={110} size={8} /> : null}
            </motion.div>
            {/* Передний карман поверх письма */}
            <div
              className="absolute inset-0 z-20 rounded-2xl bg-[oklch(0.5_0.15_25)]"
              style={{ clipPath: "polygon(0 38%, 50% 72%, 100% 38%, 100% 100%, 0 100%)" }}
            />
            {/* Клапан: откидывается назад по оси X */}
            <motion.div
              className="absolute inset-x-0 top-0 h-[62%] origin-top bg-[oklch(0.46_0.14_25)] [backface-visibility:hidden]"
              style={{ clipPath: "polygon(0 0, 100% 0, 50% 100%)", borderRadius: "1rem 1rem 0 0" }}
              initial={false}
              animate={stage === "opening" ? { rotateX: 180, zIndex: 5 } : { rotateX: 0, zIndex: 30 }}
              transition={{ duration: 0.6, ease }}
            />
            {/* Сургучная печать на острие клапана */}
            <motion.div
              className="absolute top-[62%] left-1/2 z-40 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-amber text-amber-ink shadow-[0_0_0_4px_oklch(0.7_0.14_70/0.35),0_8px_20px_-6px_rgb(0_0_0/0.7)]"
              initial={false}
              animate={stage === "opening" ? { scale: 0, rotate: -40, opacity: 0 } : { scale: 1, rotate: 0, opacity: 1 }}
              transition={{ duration: 0.35, ease }}
            >
              <SantaHatIcon aria-hidden className="size-8" />
            </motion.div>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
            <p className="text-frost text-balance">{lead ?? t("envelope.lead")}</p>
            <Button size="lg" className="w-full" onClick={open} disabled={stage !== "sealed"}>
              {t("envelope.open")}
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
