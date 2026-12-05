"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";

export type StepsCopy = {
  title: string;
  steps: { id: string; step: string; title: string; text: string }[];
  demo: {
    code: string;
    joinButton: string;
    wishNew: string;
    wishOld: string[];
    yourReceiver: string;
    receivers: string[];
    notifyFrom: string;
    notifyText: string;
    bought: string;
    received: string;
    santa: string;
    receiver: string;
    allLit: string;
  };
};

const spring = { type: "spring", bounce: 0, visualDuration: 0.5 } as const;

/** Шаги демо по кругу, только пока карточка на экране; при «уменьшить движение» — сразу финал. */
function useLoop(steps: number, stepMs: number, inView: boolean, reduced: boolean) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced || !inView) return;
    const id = window.setInterval(() => setStep((s) => (s + 1) % steps), stepMs);
    return () => window.clearInterval(id);
  }, [steps, stepMs, inView, reduced]);
  return reduced ? steps - 1 : step;
}

function useDemo(steps: number, stepMs: number) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.6 });
  const reduced = Boolean(useReducedMotion());
  return { ref, step: useLoop(steps, stepMs, inView, reduced) };
}

const panel = "relative flex min-h-60 flex-col justify-center rounded-2xl border border-white/10 bg-black/30 p-5";

/* 1. Вступление: код печатается по буквам, кнопка нажимается. */
function JoinDemo({ code, button }: { code: string; button: string }) {
  const { ref, step } = useDemo(code.length + 4, 220);
  const typed = Math.min(step, code.length);
  const pressed = step === code.length + 1;
  return (
    <div ref={ref} className={panel} aria-hidden>
      <div className="flex h-14 items-center rounded-xl border border-white/15 bg-black/30 px-4 font-mono text-2xl tracking-[0.18em] text-snow">
        {code.slice(0, typed)}
        <motion.span className="ml-0.5 inline-block h-7 w-[2px] bg-amber" animate={{ opacity: [1, 0, 1] }} transition={{ duration: 0.9, repeat: Infinity }} />
      </div>
      <motion.span
        className="mt-3 flex h-12 items-center justify-center rounded-xl bg-amber font-semibold text-amber-ink"
        animate={{ scale: pressed ? 0.95 : 1, opacity: typed === code.length ? 1 : 0.45 }}
        transition={{ type: "spring", bounce: 0.4, visualDuration: 0.25 }}
      >
        {button}
      </motion.span>
    </div>
  );
}

/* 2. Вишлист: новое желание въезжает сверху, остальные сдвигаются. */
function WishDemo({ fresh, old }: { fresh: string; old: string[] }) {
  const { ref, step } = useDemo(3, 1500);
  const items = step >= 1 ? [fresh, ...old] : old;
  return (
    <div ref={ref} className={panel} aria-hidden>
      <ul className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {items.map((w) => (
            <motion.li
              key={w}
              layout
              initial={{ opacity: 0, y: -24, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ type: "spring", bounce: 0.25, visualDuration: 0.45 }}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 ${w === fresh ? "bg-amber/15 text-amber ring-1 ring-amber/40" : "bg-white/[0.06] text-snow"}`}
            >
              <span className={`size-2 rounded-full ${w === fresh ? "bg-amber shadow-[0_0_10px_rgb(245_181_74/0.9)]" : "bg-frost/60"}`} />
              {w}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

/* 3. Жеребьёвка: имя крутится, как барабан, и останавливается на получателе. */
function DrawDemo({ label, names }: { label: string; names: string[] }) {
  const { ref, step } = useDemo(names.length + 3, 260);
  const settled = step >= names.length;
  const shown = names[Math.min(step, names.length - 1)];
  return (
    <div ref={ref} className={`${panel} items-center text-center`} aria-hidden>
      <span className="text-sm text-frost">{label}</span>
      <div className="relative mt-3 h-16 w-full overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={shown + step}
            className={`absolute inset-x-0 font-display text-5xl font-bold ${settled ? "text-amber" : "text-snow/70"}`}
            initial={{ y: "-100%", opacity: 0, filter: "blur(4px)" }}
            animate={{ y: "0%", opacity: 1, filter: settled ? "blur(0px)" : "blur(1.5px)" }}
            exit={{ y: "100%", opacity: 0 }}
            transition={settled ? { type: "spring", bounce: 0.45, visualDuration: 0.5 } : { duration: 0.18, ease: "linear" }}
          >
            {shown}
          </motion.span>
        </AnimatePresence>
      </div>
      <motion.span
        className="mt-3 h-1 rounded-full bg-amber"
        animate={{ width: settled ? "40%" : "8%", opacity: settled ? 1 : 0.4 }}
        transition={spring}
      />
    </div>
  );
}

/* 4. Чат: уведомление «Тайный Санта написал вам» выезжает, как на телефоне. */
function NotifyDemo({ from, text }: { from: string; text: string }) {
  const { ref, step } = useDemo(3, 1500);
  return (
    <div ref={ref} className={`${panel} overflow-hidden`} aria-hidden>
      <div className="mx-auto h-48 w-full max-w-[260px] rounded-[28px] border-4 border-white/10 bg-[linear-gradient(#1a2338,#0c111c)] p-3">
        <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-white/15" />
        <AnimatePresence>
          {step >= 1 ? (
            <motion.div
              key="n"
              className="flex gap-3 rounded-2xl bg-white/90 p-3 text-left shadow-xl"
              initial={{ y: -70, opacity: 0, scale: 0.9 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -70, opacity: 0 }}
              transition={{ type: "spring", bounce: 0.3, visualDuration: 0.5 }}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-night font-display font-bold text-amber">?</span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-ink-dim">{from}</span>
                <span className="block text-sm leading-snug font-medium text-amber-ink">{text}</span>
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* 5. Подарок: Санта отмечает «куплен», получатель — «получен»; галочки рисуются. */
function Check({ on, label, who }: { on: boolean; label: string; who: string }) {
  return (
    <div className="flex items-center gap-4 rounded-xl bg-white/[0.06] px-4 py-3">
      <motion.span
        className="grid size-8 place-items-center rounded-lg border-2"
        animate={{ borderColor: on ? "rgb(127 214 164)" : "rgb(255 255 255 / 0.25)", backgroundColor: on ? "rgb(127 214 164 / 0.18)" : "rgb(0 0 0 / 0)" }}
        transition={spring}
      >
        <svg viewBox="0 0 24 24" width="20" height="20">
          <motion.path d="M5 12.5 10 17 19 7" fill="none" stroke="rgb(127 214 164)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: on ? 1 : 0 }} transition={{ duration: 0.35, ease: "easeOut" }} />
        </svg>
      </motion.span>
      <span>
        <span className="block font-semibold text-snow">{label}</span>
        <span className="block text-sm text-frost">{who}</span>
      </span>
    </div>
  );
}

function GiftDemo({ bought, received, santa, receiver }: { bought: string; received: string; santa: string; receiver: string }) {
  const { ref, step } = useDemo(4, 1100);
  return (
    <div ref={ref} className={`${panel} gap-3`} aria-hidden>
      <Check on={step >= 1} label={bought} who={santa} />
      <Check on={step >= 2} label={received} who={receiver} />
    </div>
  );
}

/* 6. Раскрытие: гирлянда загорается целиком, лампочка за лампочкой. */
function LitDemo({ label }: { label: string }) {
  const { ref, step } = useDemo(12, 260);
  const bulbs = 9;
  return (
    <div ref={ref} className={`${panel} items-center`} aria-hidden>
      <svg viewBox="0 0 320 110" className="w-full max-w-[320px] overflow-visible">
        <path d="M6 20 Q 160 90 314 20" fill="none" stroke="#05080a" strokeWidth="3" />
        {Array.from({ length: bulbs }, (_, i) => {
          const t = (i + 0.5) / bulbs;
          const x = 6 + t * 308;
          const y = 20 + 4 * t * (1 - t) * 70;
          const on = step > i;
          return (
            <g key={i} transform={`translate(${x} ${y}) rotate(${(t - 0.5) * 30})`}>
              <motion.circle cy={22} r={20} fill="#ffb46b" initial={false} animate={{ opacity: on ? 0.35 : 0, scale: on ? 1 : 0.4 }} transition={spring} style={{ filter: "blur(6px)" }} />
              <rect x={-4} y={0} width={8} height={9} rx={2} fill="#0e140f" />
              <motion.path d="M0 8c-7 0-10 7-9.5 13 .5 6 5 11 9.5 11.5 4.5-.5 9-5.5 9.5-11.5.5-6-2.5-13-9.5-13Z" initial={false} animate={{ fill: on ? "#ffd29a" : "#3a2a1c" }} transition={{ duration: 0.25 }} />
            </g>
          );
        })}
      </svg>
      <motion.span className="mt-2 font-display text-2xl font-bold text-amber" animate={{ opacity: step >= bulbs ? 1 : 0, y: step >= bulbs ? 0 : 8 }} transition={spring}>
        {label}
      </motion.span>
    </div>
  );
}

/* ---------- Карточки и стопка ---------- */

/** У каждой карточки своё дерево и свой оттенок краски, чтобы стопка не была шестью одинаковыми плашками. */
const TONES = [
  "bg-[linear-gradient(135deg,rgb(120_70_35/0.55),rgb(40_22_12/0.85))]",
  "bg-[linear-gradient(135deg,rgb(31_77_58/0.75),rgb(10_30_22/0.9))]",
  "bg-[linear-gradient(135deg,rgb(140_42_60/0.7),rgb(48_12_20/0.9))]",
  "bg-[linear-gradient(135deg,rgb(40_58_100/0.75),rgb(12_18_36/0.92))]",
  "bg-[linear-gradient(135deg,rgb(150_100_30/0.6),rgb(50_30_8/0.9))]",
  "bg-[linear-gradient(135deg,rgb(95_60_40/0.6),rgb(20_12_8/0.9))]",
];

function StepCard({ index, total, progress, step, demo }: { index: number; total: number; progress: MotionValue<number>; step: StepsCopy["steps"][number]; demo: ReactNode }) {
  const start = index / total;
  const scale = useTransform(progress, [start, 1], [1, 1 - (total - index) * 0.035]);
  const dim = useTransform(progress, [start, Math.min(1, start + 1.5 / total)], [0, 0.5]);
  const flip = index % 2 === 1;
  return (
    <li className="sticky flex h-[86svh] items-start justify-center" style={{ top: `calc(10svh + ${index * 18}px)` }}>
      <motion.div className="relative w-full max-w-5xl origin-top" style={{ scale }}>
        <div className={`relative overflow-hidden rounded-[18px] border border-white/10 bg-[#0b101b] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)] ${TONES[index % TONES.length]}`}>
          <div aria-hidden className="absolute inset-0 bg-[url('/textures/wood_table_001_diff_1k.jpg')] bg-[length:520px] opacity-25 mix-blend-overlay" />
          <div className={`relative grid gap-8 p-7 sm:p-12 md:grid-cols-2 md:items-center ${flip ? "md:[&>*:first-child]:order-2" : ""}`}>
            <div>
              <span className="font-display text-[clamp(4.5rem,10vw,7.5rem)] leading-none font-extrabold text-amber">{step.step}</span>
              <h3 className="mt-3 font-display text-[clamp(2.2rem,4.5vw,3.2rem)] leading-none font-bold text-snow">{step.title}</h3>
              <p className="mt-4 max-w-[36ch] text-lg leading-relaxed text-[#e9dcc9]">{step.text}</p>
            </div>
            {demo}
          </div>
        </div>
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[18px] bg-black" style={{ opacity: dim }} />
      </motion.div>
    </li>
  );
}

/** Гирлянда-прогресс сбоку: по лампочке на шаг, загорается по мере прокрутки стопки. */
function ProgressRail({ progress, total }: { progress: MotionValue<number>; total: number }) {
  return (
    <div aria-hidden className="pointer-events-none sticky top-[14svh] float-left -ml-2 hidden h-[72svh] w-10 xl:block">
      <svg viewBox="0 0 40 400" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path d="M20 0 C 8 60, 32 120, 20 200 S 8 340, 20 400" fill="none" stroke="#05080a" strokeWidth="2.5" />
      </svg>
      {Array.from({ length: total }, (_, i) => (
        <RailBulb key={i} index={i} total={total} progress={progress} />
      ))}
    </div>
  );
}

function RailBulb({ index, total, progress }: { index: number; total: number; progress: MotionValue<number> }) {
  // Диапазон должен лежать внутри 0…1: иначе нативная ScrollTimeline отказывается его принять.
  const at = (index + 0.5) / total;
  const glow = useTransform(progress, [Math.max(0, at - 0.06), at], [0, 1]);
  const fill = useTransform(glow, [0, 1], ["#3a2a1c", "#ffd29a"]);
  return (
    <div className="absolute left-1/2 -translate-x-1/2" style={{ top: `${((index + 0.5) / total) * 100}%` }}>
      <motion.span className="absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgb(255_180_100/0.6),transparent_70%)]" style={{ opacity: glow }} />
      <svg viewBox="0 0 20 34" width="18" height="30" className="relative">
        <rect x="6" y="0" width="8" height="9" rx="2" fill="#0e140f" />
        <motion.path d="M10 8c-7 0-10 7-9.5 13 .5 6 5 11 9.5 11.5 4.5-.5 9-5.5 9.5-11.5.5-6-2.5-13-9.5-13Z" style={{ fill }} />
      </svg>
    </div>
  );
}

export function Steps({ copy }: { copy: StepsCopy }) {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const d = copy.demo;
  const demos: Record<string, ReactNode> = {
    join: <JoinDemo code={d.code} button={d.joinButton} />,
    wishlist: <WishDemo fresh={d.wishNew} old={d.wishOld} />,
    draw: <DrawDemo label={d.yourReceiver} names={d.receivers} />,
    chat: <NotifyDemo from={d.notifyFrom} text={d.notifyText} />,
    gift: <GiftDemo bought={d.bought} received={d.received} santa={d.santa} receiver={d.receiver} />,
    reveal: <LitDemo label={d.allLit} />,
  };

  return (
    <section className="relative px-5 sm:px-8">
      <motion.h2
        className="mx-auto max-w-6xl pt-10 text-center font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-tight font-bold text-snow"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ ...spring, visualDuration: 0.6 }}
      >
        {copy.title}
      </motion.h2>
      <div className="relative mx-auto mt-10 max-w-6xl">
        <ProgressRail progress={scrollYProgress} total={copy.steps.length} />
        <ol ref={ref} className="relative pb-[8svh]">
          {copy.steps.map((s, i) => (
            <StepCard key={s.id} index={i} total={copy.steps.length} progress={scrollYProgress} step={s} demo={demos[s.id]} />
          ))}
        </ol>
      </div>
    </section>
  );
}
