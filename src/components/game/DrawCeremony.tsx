"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { GiftIcon } from "@/components/icons";

const COLORS = ["var(--color-amber)", "var(--color-coral)", "var(--color-mint)", "var(--color-glow)"];
const MAX_BOXES = 12;

function shuffled(list: number[]) {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

/**
 * Пока сервер раздаёт пары, подарки участников перемешиваются по экрану (layout-анимация), потом разом
 * вспыхивают. Чисто декоративно: пары считает только сервер, здесь их нет.
 */
export function DrawCeremony({ count, done }: { count: number; done: boolean }) {
  const t = useTranslations("game");
  const [order, setOrder] = useState(() => Array.from({ length: Math.min(Math.max(count, 3), MAX_BOXES) }, (_, i) => i));

  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setOrder((current) => shuffled(current)), 420);
    return () => clearInterval(id);
  }, [done]);

  return createPortal(
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-50 grid place-items-center bg-night/90 px-6 backdrop-blur-sm"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-10">
        <div className="flex max-w-xs flex-wrap justify-center gap-4">
          {order.map((box, slot) => (
            <motion.div
              key={box}
              layout
              transition={{
                layout: { type: "spring", bounce: 0.35, visualDuration: 0.38 },
                default: done ? { duration: 0.55, delay: slot * 0.07, ease: [0.22, 1, 0.36, 1] } : { type: "spring", bounce: 0.4 },
              }}
              animate={done ? { scale: [1, 1.3, 1], y: [0, -14, 0], rotate: 0 } : { rotate: slot % 2 ? 9 : -9 }}
              className="grid size-16 place-items-center rounded-2xl ring-1 ring-white/10 sm:size-[4.5rem]"
              style={{
                color: COLORS[box % COLORS.length],
                background: "color-mix(in oklab, currentColor 18%, transparent)",
                boxShadow: done ? "0 0 28px -4px currentColor" : "none",
              }}
            >
              <GiftIcon aria-hidden className="size-8" />
            </motion.div>
          ))}
        </div>
        <motion.p
          key={done ? "done" : "mixing"}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="font-display text-2xl font-bold text-snow text-balance text-center"
        >
          {done ? t("draw.ceremonyDone") : t("draw.ceremonyMixing")}
        </motion.p>
      </div>
    </motion.div>,
    document.body,
  );
}
