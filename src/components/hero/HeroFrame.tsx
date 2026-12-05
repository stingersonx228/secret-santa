"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/** Рамка снимка: следит за курсором и подсвечивает буквы рядом с ним. Только для мыши. */
export function HeroFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);

  const move = (e: PointerEvent<HTMLSpanElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
    el.style.setProperty("--torch", "1");
  };

  const leave = () => ref.current?.style.setProperty("--torch", "0");

  return (
    <span
      ref={ref}
      onPointerMove={move}
      onPointerLeave={leave}
      className="hero-frame relative block aspect-[1376/768] w-full"
    >
      {children}
    </span>
  );
}
