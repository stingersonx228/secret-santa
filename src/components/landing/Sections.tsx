"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";

/* ---------- Падающие ёлочные игрушки между блоками ---------- */

function Bulb({ hue = "#ffb46b" }: { hue?: string }) {
  return (
    <svg viewBox="0 0 60 100" className="size-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id="bulbGlass" cx="40%" cy="38%" r="70%">
          <stop offset="0" stopColor="#fff6e6" />
          <stop offset="0.35" stopColor={hue} />
          <stop offset="1" stopColor="#7a3b10" />
        </radialGradient>
        <radialGradient id="halo">
          <stop offset="0" stopColor="#ffb46b" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffb46b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="30" cy="62" r="46" fill="url(#halo)" />
      <rect x="21" y="2" width="18" height="24" rx="4" fill="#1a2219" />
      <path d="M30 22C14 22 7 40 8 58c1 18 13 34 22 36 9-2 21-18 22-36 1-18-6-36-22-36Z" fill="url(#bulbGlass)" />
      <path d="M20 40c-3 6-4 14-2 22" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Bauble() {
  return (
    <svg viewBox="0 0 80 96" className="size-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id="bauble" cx="35%" cy="35%" r="75%">
          <stop offset="0" stopColor="#ffd9a0" />
          <stop offset="0.3" stopColor="#c8892f" />
          <stop offset="1" stopColor="#3c2208" />
        </radialGradient>
      </defs>
      <path d="M40 2v10" stroke="#9aa7bd" strokeWidth="2" />
      <rect x="31" y="11" width="18" height="10" rx="2" fill="#b9a27a" />
      <circle cx="40" cy="56" r="36" fill="url(#bauble)" />
      <path d="M8 52c20 8 44 8 64 0" stroke="#f3e5ca" strokeOpacity="0.35" strokeWidth="3" fill="none" />
      <ellipse cx="28" cy="42" rx="7" ry="10" fill="#fff" opacity="0.35" transform="rotate(-25 28 42)" />
    </svg>
  );
}

function Gift() {
  return (
    <svg viewBox="0 0 90 90" className="size-full overflow-visible" aria-hidden>
      <rect x="8" y="34" width="74" height="50" rx="4" fill="#7a2232" />
      <rect x="4" y="22" width="82" height="16" rx="3" fill="#8f2a3c" />
      <rect x="40" y="22" width="10" height="62" fill="#e9c27a" />
      <path d="M45 22c-6-12-22-16-22-8s14 8 22 8Zm0 0c6-12 22-16 22-8s-14 8-22 8Z" fill="none" stroke="#e9c27a" strokeWidth="5" strokeLinejoin="round" />
      <rect x="8" y="34" width="74" height="6" fill="#000" opacity="0.18" />
    </svg>
  );
}

type Toy = { kind: "bulb" | "bauble" | "gift"; x: string; size: number; from: number; to: number; spin: number; delay: number };

const TOYS: Toy[] = [
  { kind: "bulb", x: "8%", size: 90, from: -40, to: 560, spin: 70, delay: 0 },
  { kind: "bauble", x: "78%", size: 120, from: -120, to: 520, spin: -50, delay: 0.1 },
  // Игрушки держатся по краям: коробка, падавшая через центр, перекрывала заголовок (нашёл QA 06.12).
  { kind: "gift", x: "86%", size: 96, from: -260, to: 620, spin: 35, delay: 0.2 },
  { kind: "bulb", x: "2%", size: 70, from: -300, to: 480, spin: -90, delay: 0.05 },
  { kind: "bauble", x: "22%", size: 80, from: -360, to: 640, spin: 60, delay: 0.15 },
];

function FallingToy({ toy, progress, reduced }: { toy: Toy; progress: MotionValue<number>; reduced: boolean }) {
  const y = useTransform(progress, [0, 1], [toy.from, toy.to]);
  const rotate = useTransform(progress, [0, 1], [-toy.spin / 2, toy.spin]);
  return (
    <motion.div
      className="absolute top-0"
      style={{ left: toy.x, width: toy.size, height: toy.size * 1.4, y: reduced ? 0 : y, rotate: reduced ? 0 : rotate }}
    >
      {toy.kind === "bulb" ? <Bulb /> : toy.kind === "bauble" ? <Bauble /> : <Gift />}
    </motion.div>
  );
}

/** Ёлочные игрушки падают и вращаются вместе с прокруткой, пока под ними проходит заголовок. */
export function FallingToys({ title, text }: { title: string; text: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduced = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  return (
    <section ref={ref} className="relative h-[110svh] overflow-hidden">
      {TOYS.map((t, i) => (
        <FallingToy key={i} toy={t} progress={scrollYProgress} reduced={reduced} />
      ))}
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        <motion.h2
          className="max-w-[16ch] font-display text-[clamp(2.4rem,6vw,4.4rem)] leading-[1.02] font-extrabold text-snow"
          initial={{ opacity: 0, scale: 0.94 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.7 }}
          transition={{ type: "spring", bounce: 0, visualDuration: 0.7 }}
        >
          {title}
        </motion.h2>
        <p className="mt-5 max-w-[44ch] text-lg text-frost">{text}</p>
      </div>
    </section>
  );
}

/* ---------- Вопросы и ответы ---------- */

export type Qa = { q: string; a: string };

function FaqItem({ qa, open, onToggle }: { qa: Qa; open: boolean; onToggle: () => void }) {
  return (
    <li className="border-b border-wire-strong/60">
      <h3>
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-16 w-full items-center justify-between gap-6 py-5 text-left text-xl font-semibold text-snow">
          {qa.q}
          <motion.svg viewBox="0 0 24 24" width="22" height="22" className="shrink-0 text-amber" animate={{ rotate: open ? 45 : 0 }} transition={{ type: "spring", bounce: 0, visualDuration: 0.25 }} aria-hidden>
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </motion.svg>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="a"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", bounce: 0, visualDuration: 0.3 }}
            style={{ overflow: "hidden" }}
          >
            <p className="max-w-[60ch] pb-6 text-lg leading-relaxed text-frost">{qa.a}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </li>
  );
}

export function Faq({ title, items }: { title: string; items: Qa[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="mx-auto max-w-3xl px-5 py-24 sm:px-8 sm:py-32">
      <h2 className="font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-tight font-bold text-snow">{title}</h2>
      <ul className="mt-10">
        {items.map((qa, i) => (
          <FaqItem key={qa.q} qa={qa} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
        ))}
      </ul>
    </section>
  );
}

/* ---------- Финал ---------- */

export function FinalCta({ title, text, play, gather }: { title: string; text: string; play: string; gather: string }) {
  return (
    <section className="relative overflow-hidden px-5 py-28 text-center sm:py-36">
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-full bg-[radial-gradient(50%_60%_at_50%_100%,rgb(255_170_90/0.22),transparent_70%)]" />
      <motion.div
        className="relative"
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ type: "spring", bounce: 0, visualDuration: 0.6 }}
      >
        <h2 className="mx-auto max-w-[18ch] font-display text-[clamp(2.4rem,6vw,4.4rem)] leading-[1.02] font-extrabold text-snow">{title}</h2>
        <p className="mx-auto mt-5 max-w-[44ch] text-lg text-frost">{text}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/join" className="wood-btn wood-btn--primary">
            {play}
          </Link>
          <Link href="/groups/new" className="wood-btn">
            {gather}
          </Link>
        </div>
      </motion.div>
    </section>
  );
}
