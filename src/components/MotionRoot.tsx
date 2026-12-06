"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Одна настройка на всё приложение: при «уменьшить движение» Motion выключает сдвиги и масштаб, оставляя прозрачность. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
