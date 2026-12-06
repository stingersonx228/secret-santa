"use client";

import { motion } from "motion/react";

const COLORS = ["var(--color-amber)", "var(--color-coral)", "var(--color-mint)", "var(--color-glow)", "var(--color-snow)"];

/** Вспышка искр из центра родителя (родитель: relative). Перезапуск: смените key. Декор, скрыт от диктора. */
export function Burst({ count = 14, radius = 46, size = 7, delay = 0 }: { count?: number; radius?: number; size?: number; delay?: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const reach = radius * (i % 3 === 0 ? 1.25 : i % 3 === 1 ? 0.85 : 1);
        return (
          <motion.span
            key={i}
            className="absolute rounded-full"
            style={{ width: size, height: size, background: COLORS[i % COLORS.length], boxShadow: "0 0 10px currentColor" }}
            initial={{ x: 0, y: 0, scale: 0.4, opacity: delay ? 0 : 1 }}
            animate={{ x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, scale: [0.4, 1.1, 0], opacity: [1, 1, 0] }}
            transition={{ delay, duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          />
        );
      })}
    </span>
  );
}
