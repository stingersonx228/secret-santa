"use client";

import { motion } from "motion/react";

/**
 * Силуэт «Санта на санях с упряжкой», нарисован с нуля и смотрит влево (в сторону полёта).
 * Система координат: 600 × 160, линия полозьев на y = 40.
 */

const INK = "#16213a";

/** Олень в летящем галопе: передние ноги подогнуты, задние вытянуты, голова поднята, рога ветвятся назад. */
function Reindeer({ x, y, phase }: { x: number; y: number; phase: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.12)`}>
      <motion.g animate={{ y: [0, -4, 0, 2, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut", delay: phase }}>
        {/* Ноги рисуем штрихом: так суставы читаются, а силуэт остаётся лёгким. */}
        <g fill="none" stroke={INK} strokeWidth={4.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M-17 5 L-29 13 L-23 21" />
          <path d="M-12 6 L-27 16 L-37 18" />
          <path d="M17 5 L32 12 L45 12" />
          <path d="M13 7 L27 17 L40 21" />
        </g>
        <g fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round">
          <path d="M-31 -27 C-29 -36 -25 -42 -18 -47" />
          <path d="M-27 -37 L-34 -43" />
          <path d="M-23 -43 L-25 -51" />
          <path d="M-34 -27 C-37 -36 -35 -44 -31 -51" />
          <path d="M-36 -38 L-43 -42" />
        </g>
        <path
          fill={INK}
          d="M-26 1 C-26 -8 -12 -11 5 -10 C19 -9 28 -6 28 1 C28 8 16 10 2 10 C-14 10 -26 8 -26 1 Z
             M-24 -4 C-29 -12 -32 -18 -34 -24 L-27 -27 C-24 -20 -18 -12 -13 -8 Z
             M-35 -22 C-41 -25 -48 -25 -52 -21 C-53 -18 -50 -16 -46 -16 C-41 -15 -36 -16 -31 -19 Z
             M-30 -27 L-23 -31 L-25 -25 Z
             M27 -3 L34 -7 L32 -1 Z"
        />
      </motion.g>
    </g>
  );
}

/** Сани с завитком, Санта с мешком; поводья тянутся к упряжке. */
function Sleigh() {
  const team = [
    { x: 300, y: 4, phase: 0.15 },
    { x: 222, y: -4, phase: 0.45 },
    { x: 144, y: 4, phase: 0.05 },
    { x: 66, y: -4, phase: 0.3 },
  ];
  return (
    <svg viewBox="0 -70 600 130" className="size-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id="sleighLantern">
          <stop offset="0" stopColor="#ffe6b8" stopOpacity="1" />
          <stop offset="0.3" stopColor="#ffb46b" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ffb46b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Поводья и постромки: от рук Санты к упряжке, между оленями. */}
      <g fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round">
        <path d="M436 0 C400 -4 352 -6 326 -2" />
        <path d="M276 -2 C262 -6 252 -8 246 -8 M198 -8 C186 -4 176 0 170 0 M120 0 C108 -4 98 -8 92 -8" />
      </g>

      {team.map((r) => (
        <Reindeer key={r.x} x={r.x} y={r.y} phase={r.phase} />
      ))}

      <g fill={INK}>
        {/* Мешок с подарками за спиной. */}
        <path d="M498 12 C490 -10 504 -32 522 -29 C540 -26 546 -2 538 16 Z" />
        {/* Санта: тело, голова, борода, шапка с помпоном. */}
        <path d="M464 18 C460 0 468 -14 481 -14 C494 -14 500 0 498 18 Z" />
        <circle cx="480" cy="-22" r="8" />
        <path d="M472 -20 C470 -10 476 -5 481 -5 C486 -5 489 -10 488 -17 Z" />
        <path d="M473 -27 C477 -40 492 -45 503 -36 C497 -36 492 -32 488 -29 Z" />
        <circle cx="505" cy="-34" r="3.6" />
        {/* Кузов саней: высокая спинка сзади, завиток спереди. */}
        <path d="M398 30 C390 12 398 -4 412 -1 C420 1 419 10 412 12 L420 18 L520 18 C530 18 537 4 541 -12 L557 -14 C556 6 553 24 541 31 Z" />
      </g>
      {/* Рука с поводьями. */}
      <path d="M470 -2 C458 4 448 4 436 0" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      {/* Полозья с завитком и стойки. */}
      <g fill="none" stroke={INK} strokeWidth={3.6} strokeLinecap="round">
        <path d="M562 40 L382 40 C370 40 366 30 374 26 C380 23 385 30 379 33" />
        <path d="M418 31 L418 40 M470 31 L470 40 M524 31 L524 40" />
      </g>

      {/* Фонарь на передке. */}
      <motion.circle cx="404" cy="-6" r="22" fill="url(#sleighLantern)" animate={{ opacity: [0.75, 1, 0.75] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
      <circle cx="404" cy="-6" r="2.6" fill="#fff4d8" />
    </svg>
  );
}

/** Шлейф искр за санями: точки появляются у полозьев и гаснут, опускаясь. */
function Sparkles() {
  return (
    <div className="absolute top-[62%] left-full flex gap-2.5" aria-hidden>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <motion.span
          key={i}
          className="size-1 rounded-full bg-[#ffe6b8] shadow-[0_0_8px_#ffb46b]"
          animate={{ opacity: [0, 1, 0], y: [0, 5 + i, 12 + i * 2] }}
          transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.16, ease: "easeOut" }}
        />
      ))}
    </div>
  );
}

/** Сани пролетают по небу дугой справа налево — через луну, — уходят за край и через паузу возвращаются. */
export function SantaSleigh() {
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute top-[11%] left-0 aspect-[600/130] w-[clamp(280px,34vw,560px)]"
      initial={{ x: "120vw", y: 30 }}
      animate={{ x: ["120vw", "-70vw"], y: [30, -6, 24], rotate: [-3, 1.5, -2] }}
      transition={{
        x: { duration: 24, ease: "linear", repeat: Infinity },
        y: { duration: 24, ease: "easeInOut", repeat: Infinity },
        rotate: { duration: 24, ease: "easeInOut", repeat: Infinity },
      }}
    >
      <div className="relative size-full">
        <Sleigh />
        <Sparkles />
      </div>
    </motion.div>
  );
}
