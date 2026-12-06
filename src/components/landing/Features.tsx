"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";

export type FeaturesCopy = {
  title: string;
  wishlist: { title: string; text: string; wants: string[]; noGiftLabel: string; noGift: string[] };
  chat: { title: string; text: string; santa: string; ask: string; reply: string };
  draw: { title: string; text: string; names: string[]; exclusion: [string, string]; exclusionLabel: string };
  reveal: { title: string; text: string; tap: string; who: string; name: string };
};

const spring = { type: "spring", bounce: 0, visualDuration: 0.5 } as const;

/** Повторяет шаги демо по кругу, но только пока карточка на экране; при «уменьшить движение» сразу показывает финал. */
function useLoop(steps: number, stepMs: number, inView: boolean, reduced: boolean) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced || !inView) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % steps), stepMs);
    return () => window.clearInterval(id);
  }, [steps, stepMs, inView, reduced]);
  return reduced ? steps - 1 : step;
}

function Card({ className, children, delay = 0 }: { className?: string; children: ReactNode; delay?: number }) {
  return (
    <motion.li
      className={`relative overflow-hidden rounded-[18px] border border-white/[0.07] bg-[linear-gradient(160deg,#141c2c,#0b111d_60%)] p-7 sm:p-9 ${className ?? ""}`}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ ...spring, visualDuration: 0.7, delay }}
    >
      {children}
    </motion.li>
  );
}

function CardText({ title, text }: { title: string; text: string }) {
  return (
    <div className="relative">
      <h3 className="font-display text-[1.9rem] leading-none font-bold text-snow">{title}</h3>
      <p className="mt-3 max-w-[34ch] leading-relaxed text-frost">{text}</p>
    </div>
  );
}

/* ---------- Вишлист: пункты «не дарить» зачёркиваются по одному ---------- */

function WishlistDemo({ copy }: { copy: FeaturesCopy["wishlist"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const reduced = Boolean(useReducedMotion());
  const struck = useLoop(copy.noGift.length + 2, 1100, inView, reduced);

  return (
    <div ref={ref} className="relative rounded-2xl border border-white/[0.06] bg-black/25 p-5" aria-hidden>
      <ul className="flex flex-col gap-2.5">
        {copy.wants.map((w) => (
          <li key={w} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-4 py-3 text-snow">
            <span className="size-2 rounded-full bg-amber shadow-[0_0_10px_rgb(245_181_74/0.8)]" />
            {w}
          </li>
        ))}
      </ul>
      <p className="mt-5 mb-2.5 text-sm font-semibold tracking-wide text-coral">{copy.noGiftLabel}</p>
      <ul className="flex flex-wrap gap-2">
        {copy.noGift.map((n, i) => {
          const on = i < struck;
          return (
            <motion.li
              key={n}
              className="relative overflow-hidden rounded-full border px-3.5 py-1.5 text-sm"
              animate={{
                borderColor: on ? "rgb(255 122 107 / 0.55)" : "rgb(255 255 255 / 0.12)",
                color: on ? "rgb(255 160 150)" : "rgb(244 236 225)",
                scale: on ? 0.96 : 1,
              }}
              transition={spring}
            >
              {n}
              <motion.span
                className="absolute inset-x-2 top-1/2 h-[2px] origin-left rounded-full bg-coral"
                initial={false}
                animate={{ scaleX: on ? 1 : 0 }}
                transition={{ ...spring, visualDuration: 0.35 }}
              />
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Тайный чат: Санта печатает, получатель отвечает ---------- */

function Typing() {
  return (
    <span className="flex gap-1 px-1 py-1.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-1.5 rounded-full bg-frost"
          animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function ChatDemo({ copy }: { copy: FeaturesCopy["chat"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const reduced = Boolean(useReducedMotion());
  // 0 — Санта печатает, 1 — вопрос, 2 — получатель печатает, 3 — ответ, 4 — пауза.
  const step = useLoop(5, 1300, inView, reduced);
  const bubble = { initial: { opacity: 0, y: 14, scale: 0.92 }, animate: { opacity: 1, y: 0, scale: 1 }, exit: { opacity: 0 }, transition: spring };

  return (
    <div ref={ref} className="relative flex min-h-56 flex-col justify-end gap-3 rounded-2xl border border-white/[0.06] bg-black/25 p-5" aria-hidden>
      <div className="flex items-end gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#3a4660,#141b29)] font-display text-lg font-bold text-amber">?</span>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-amber">{copy.santa}</span>
          <AnimatePresence mode="popLayout" initial={false}>
            {step === 0 ? (
              <motion.span key="t" className="w-fit rounded-2xl rounded-bl-md bg-[#1e283b] px-3 py-1.5" {...bubble}>
                <Typing />
              </motion.span>
            ) : (
              <motion.span key="q" className="w-fit max-w-[22ch] rounded-2xl rounded-bl-md bg-[#1e283b] px-4 py-2.5 text-snow" {...bubble}>
                {copy.ask}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="flex min-h-11 justify-end">
        <AnimatePresence mode="popLayout" initial={false}>
          {step === 2 ? (
            <motion.span key="t" className="w-fit rounded-2xl rounded-br-md bg-amber/90 px-3 py-1.5" {...bubble}>
              <Typing />
            </motion.span>
          ) : step >= 3 ? (
            <motion.span key="a" className="w-fit max-w-[22ch] rounded-2xl rounded-br-md bg-amber px-4 py-2.5 font-medium text-amber-ink" {...bubble}>
              {copy.reply}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- Жеребьёвка: получатели перетасовываются, исключение соблюдается ---------- */

/** Случайная перестановка без самодарения и без исключённой пары (в любую сторону). */
function drawPairs(names: string[], exclusion: [string, string]) {
  const blocked = (a: string, b: string) => a === b || (a === exclusion[0] && b === exclusion[1]) || (a === exclusion[1] && b === exclusion[0]);
  for (let attempt = 0; attempt < 500; attempt++) {
    const r = [...names];
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    if (r.every((to, i) => !blocked(names[i], to))) return r;
  }
  return [...names.slice(1), names[0]];
}

function DrawDemo({ copy }: { copy: FeaturesCopy["draw"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const reduced = Boolean(useReducedMotion());
  const [receivers, setReceivers] = useState(() => [...copy.names.slice(1), copy.names[0]]);

  useEffect(() => {
    if (reduced || !inView) return;
    const id = window.setInterval(() => setReceivers(drawPairs(copy.names, copy.exclusion)), 1800);
    return () => window.clearInterval(id);
  }, [copy.names, copy.exclusion, inView, reduced]);

  return (
    <div ref={ref} className="relative rounded-2xl border border-white/[0.06] bg-black/25 p-5" aria-hidden>
      <div className="grid grid-cols-[1fr_auto_1fr] gap-x-3">
        <ul className="flex flex-col gap-2">
          {copy.names.map((giver) => (
            <li key={giver} className="flex h-10 items-center truncate rounded-xl bg-white/[0.05] px-3 text-snow">
              {giver}
            </li>
          ))}
        </ul>
        <ul className="flex flex-col gap-2">
          {copy.names.map((giver) => (
            <li key={giver} className="flex h-10 items-center text-amber/80">
              <svg viewBox="0 0 24 12" width="28" height="14">
                <path d="M1 6h20m-5-4 5 4-5 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </li>
          ))}
        </ul>
        {/* Получатели переезжают между строками: layout-анимация Motion. */}
        <ul className="flex flex-col gap-2">
          {receivers.map((to) => (
            <motion.li
              key={to}
              layout
              transition={{ type: "spring", bounce: 0.2, visualDuration: 0.55 }}
              className="flex h-10 items-center truncate rounded-xl border border-amber/30 bg-amber/10 px-3 text-amber"
            >
              {to}
            </motion.li>
          ))}
        </ul>
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm text-frost">
        <span className="font-semibold text-coral">
          {copy.exclusion[0]} ✕ {copy.exclusion[1]}
        </span>
        {copy.exclusionLabel}
      </p>
    </div>
  );
}

/* ---------- Раскрытие: крышка подарка открывается, внутри имя Санты ---------- */

function RevealDemo({ copy }: { copy: FeaturesCopy["reveal"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.6 });
  const reduced = Boolean(useReducedMotion());
  const step = useLoop(3, 1800, inView, reduced);
  const open = step >= 1;

  return (
    <div ref={ref} className="relative flex min-h-64 items-end justify-center overflow-hidden rounded-2xl border border-white/[0.06] bg-black/25 pt-8" aria-hidden>
      <motion.div
        className="absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_70%,rgb(255_180_100/0.35),transparent_70%)]"
        animate={{ opacity: open ? 1 : 0 }}
        transition={{ duration: 0.6 }}
      />
      <motion.div
        className="absolute top-[10%] z-30 rounded-xl bg-snow px-5 py-3 text-center shadow-[0_10px_40px_rgb(255_170_90/0.45)]"
        animate={{ y: open ? 0 : 90, opacity: open ? 1 : 0, rotate: open ? -3 : 0 }}
        transition={{ type: "spring", bounce: 0.35, visualDuration: 0.6 }}
      >
        <span className="block text-xs font-semibold text-ink-dim">{copy.who}</span>
        <span className="font-display text-2xl font-bold text-amber-ink">{copy.name}</span>
      </motion.div>
      <div className="relative mb-6 h-28 w-40">
        <motion.div
          className="absolute -inset-x-2 top-0 z-20 h-8 rounded-md bg-[#8f2a3c] shadow-[inset_0_-3px_0_rgb(0_0_0/0.25)]"
          style={{ originX: 0, originY: 1 }}
          animate={{ rotate: open ? -32 : 0, y: open ? -6 : 0, x: open ? -54 : 0 }}
          transition={{ type: "spring", bounce: 0.3, visualDuration: 0.55 }}
        >
          <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-[#e9c27a]" />
        </motion.div>
        <div className="absolute inset-x-0 top-7 bottom-0 rounded-b-md bg-[#7a2232]">
          <span className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-[#e9c27a]" />
        </div>
      </div>
      <motion.span
        className="absolute bottom-3 text-xs text-frost"
        animate={{ opacity: open ? 0 : 1 }}
      >
        {copy.tap}
      </motion.span>
    </div>
  );
}

/** Бенто из четырёх карточек разного размера; в каждой фишка показана в действии, а не описана. */
export function Features({ copy }: { copy: FeaturesCopy }) {
  return (
    <section className="relative mx-auto max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
      <motion.h2
        className="mx-auto max-w-[18ch] text-center font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-tight font-bold text-snow"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ ...spring, visualDuration: 0.6 }}
      >
        {copy.title}
      </motion.h2>

      <ul className="mt-14 grid gap-5 lg:grid-cols-6">
        <Card className="grid gap-8 lg:col-span-4 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <CardText title={copy.wishlist.title} text={copy.wishlist.text} />
          <WishlistDemo copy={copy.wishlist} />
        </Card>
        <Card className="flex flex-col gap-8 lg:col-span-2" delay={0.08}>
          <CardText title={copy.chat.title} text={copy.chat.text} />
          <ChatDemo copy={copy.chat} />
        </Card>
        <Card className="flex flex-col gap-8 lg:col-span-3" delay={0.04}>
          <CardText title={copy.draw.title} text={copy.draw.text} />
          {/* key: при смене языка демо пересоздаётся, иначе в состоянии оставались имена прежнего языка. */}
          <DrawDemo key={copy.draw.names.join("|")} copy={copy.draw} />
        </Card>
        <Card className="grid gap-8 sm:grid-cols-[1fr_1fr] sm:items-center lg:col-span-3" delay={0.12}>
          <CardText title={copy.reveal.title} text={copy.reveal.text} />
          <RevealDemo copy={copy.reveal} />
        </Card>
      </ul>
    </section>
  );
}
