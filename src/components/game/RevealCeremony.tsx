"use client";

import { motion, useReducedMotion } from "motion/react";
import { Burst } from "./Burst";

const ease = [0.22, 1, 0.36, 1] as const;

/** Тайминги церемонии раскрытия, секунды от появления карточки. */
export const CEREMONY = {
  lid: 0.35,
  light: 0.45,
  giftee: 0.7,
  name: 0.85,
  garland: 0.4,
  after: 1.6,
} as const;

/** Подарочная коробка из CSS: красный картон, янтарная лента, бант. opening: крышка слетает, коробка растворяется. */
export function GiftBox({ opening = false, className = "" }: { opening?: boolean; className?: string }) {
  return (
    <motion.div
      aria-hidden
      className={`relative h-24 w-24 ${className}`}
      initial={opening ? { rotate: 0 } : false}
      animate={opening ? { rotate: [0, -6, 5, -3, 0] } : undefined}
      transition={{ duration: CEREMONY.lid, ease: "easeInOut" }}
    >
      <motion.div
        className="absolute inset-x-2 bottom-0 h-[60%] overflow-hidden rounded-b-lg rounded-t-sm bg-[oklch(0.48_0.16_25)] shadow-[inset_0_-10px_18px_-8px_rgb(0_0_0/0.55),0_14px_24px_-12px_rgb(0_0_0/0.8)]"
        initial={opening ? { scale: 1, opacity: 1, y: 0 } : false}
        animate={opening ? { scale: 0.7, opacity: 0, y: 8 } : undefined}
        transition={{ delay: CEREMONY.giftee - 0.05, duration: 0.35, ease }}
      >
        <span className="absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 bg-amber shadow-[0_0_0_1px_rgb(0_0_0/0.15)]" />
      </motion.div>
      <motion.div
        className="absolute inset-x-0 top-[28%] h-[20%] origin-bottom-left"
        initial={opening ? { x: 0, y: 0, rotate: 0, opacity: 1 } : false}
        animate={opening ? { y: [0, 3, -74], x: [0, 0, -18], rotate: [0, 2, -24], opacity: [1, 1, 0] } : undefined}
        transition={{ delay: CEREMONY.lid, duration: 0.75, times: [0, 0.2, 1], ease: "easeOut" }}
      >
        <span className="absolute inset-0 rounded-md bg-[oklch(0.55_0.17_25)] shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_10px_-6px_rgb(0_0_0/0.8)]" />
        <span className="absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 bg-glow" />
        <span className="absolute bottom-full left-1/2 h-5 w-6 -translate-x-[95%] translate-y-1 -rotate-[28deg] rounded-[60%_40%_40%_60%] border-[3px] border-glow bg-amber/30" />
        <span className="absolute bottom-full left-1/2 h-5 w-6 -translate-x-[5%] translate-y-1 rotate-[28deg] rounded-[40%_60%_60%_40%] border-[3px] border-glow bg-amber/30" />
        <span className="absolute bottom-full left-1/2 size-3 -translate-x-1/2 translate-y-1.5 rounded-full bg-glow" />
      </motion.div>
    </motion.div>
  );
}

/** Тёплая вспышка света из открытой коробки. */
export function LightBurst() {
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-1/2 -mt-24 -ml-24 size-48 rounded-full bg-[radial-gradient(circle,rgb(255_236_190/0.95)_0%,rgb(245_181_74/0.55)_30%,rgb(245_181_74/0)_68%)]"
      initial={{ scale: 0.2, opacity: 0 }}
      animate={{ scale: [0.2, 1.3, 1.9], opacity: [0, 1, 0] }}
      transition={{ delay: CEREMONY.light, duration: 1.1, times: [0, 0.3, 1], ease: "easeOut" }}
    />
  );
}

const FLAKES = 20;

/** Снег вместо конфетти: хлопья взлетают из коробки и медленно оседают. Детерминированно, без Math.random. */
export function SnowBurst() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: FLAKES }, (_, i) => {
        const spread = (i / (FLAKES - 1) - 0.5) * 300 + (((i * 37) % 23) - 11);
        const peak = -(70 + ((i * 41) % 80));
        const fall = 60 + ((i * 53) % 90);
        const size = 3 + (i % 4);
        return (
          <motion.span
            key={i}
            className="absolute top-1/2 left-1/2 rounded-full bg-snow shadow-[0_0_6px_rgb(255_255_255/0.8)]"
            style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 }}
            initial={{ x: 0, y: 0, opacity: 0 }}
            animate={{ x: [0, spread * 0.65, spread], y: [0, peak, fall], opacity: [0, 1, 1, 0] }}
            transition={{
              delay: CEREMONY.light + (i % 5) * 0.03,
              duration: 1.5 + (i % 4) * 0.15,
              ease: "easeOut",
              opacity: { delay: CEREMONY.light + (i % 5) * 0.03, duration: 1.5 + (i % 4) * 0.15, times: [0, 0.1, 0.7, 1] },
            }}
          />
        );
      })}
    </span>
  );
}

/** Всё, что происходит над аватаром получателя в момент раскрытия. */
export function CeremonyEffects() {
  return (
    <>
      <LightBurst />
      <SnowBurst />
      <Burst count={18} radius={92} size={6} delay={CEREMONY.light} />
    </>
  );
}

/** Имя появляется по буквам: каждая поднимается из лёгкой дымки. Экранный чтец слышит имя целиком. */
export function LetterReveal({ text, delay = 0, animate }: { text: string; delay?: number; animate: boolean }) {
  const reduce = useReducedMotion();
  if (!animate) return <>{text}</>;
  if (reduce) {
    return (
      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay, duration: 0.4 }}>
        {text}
      </motion.span>
    );
  }
  const words = text.split(" ");
  const offsets = words.map((_, w) => words.slice(0, w).reduce((sum, word) => sum + Array.from(word).length, 0));
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((word, w) => (
          <span key={w}>
            <span className="inline-flex flex-wrap justify-center">
              {Array.from(word).map((ch, c) => {
                const i = offsets[w] + c;
                return (
                  <motion.span
                    key={c}
                    className="inline-block"
                    initial={{ opacity: 0, y: "0.5em", filter: "blur(6px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{ delay: delay + i * 0.045, duration: 0.5, ease }}
                  >
                    {ch}
                  </motion.span>
                );
              })}
            </span>
            {w < words.length - 1 ? " " : null}
          </span>
        ))}
      </span>
    </>
  );
}
