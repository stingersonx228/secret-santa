"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { FOREST, ROW_W, VIEW_H } from "@/components/forest/firs";
import { Sky, SnowCanvas } from "@/components/forest/ForestBackdrop";
import { SantaSleigh } from "./SantaSleigh";

/** Силуэт лампочки гирлянды C9 с патроном: маска, через которую видно ночной лес. */
const BULB_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 160'><rect x='39' y='14' width='22' height='28' rx='4'/><path d='M50 38C24 38 11 68 13 98c2 30 22 58 37 60 15-2 35-30 37-60 2-30-11-60-37-60Z'/></svg>`;
const BULB_MASK = `url("data:image/svg+xml,${encodeURIComponent(BULB_SVG)}")`;

const NARROW = "(max-width: 767px)";
function subscribeNarrow(cb: () => void) {
  const mq = window.matchMedia(NARROW);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export type HeroCopy = {
  title: string;
  lead: string;
  words: string[];
  sub: string;
  play: string;
  gather: string;
  statement: string;
  statementSub: string;
};

/** Слово в заголовке меняется по кругу: «удивить коллег», «порадовать друзей»… */
function RotatingWord({ words }: { words: string[] }) {
  const [i, setI] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % words.length), 2400);
    return () => window.clearInterval(id);
  }, [words.length]);
  return (
    <span className="relative block h-[1.15em] overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={words[i]}
          className="absolute inset-x-0 block text-amber italic"
          initial={reduced ? { opacity: 0 } : { y: "100%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
          transition={{ type: "spring", bounce: 0.15, visualDuration: 0.5 }}
        >
          {words[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Ночной лес внутри лампочки: небо, горы, ели, снег и тёплый свет гирлянды снизу. */
function NightForest({ zoom, y }: { zoom: MotionValue<number>; y: MotionValue<string> }) {
  const still = useMotionValue(0);
  const one = useMotionValue(1);
  const row = FOREST.rows[1];
  return (
    <motion.div className="absolute inset-0" style={{ scale: zoom, y }}>
      <Sky x={still} y={still} scale={one} />
      {/* Санта на санях летит по небу позади леса. */}
      <SantaSleigh />
      <svg viewBox={`0 0 ${ROW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden>
        <path d={row.trees} fill="#0b1422" />
        <path d={row.snow} fill="#a8b8d0" opacity={0.6} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(60%_80%_at_50%_100%,rgb(255_170_90/0.35),transparent_70%)]" />
      <SnowCanvas />
    </motion.div>
  );
}

/**
 * Первый экран. Блок прилипает к экрану, и при прокрутке лампочка растёт, пока лес внутри неё
 * не займёт весь экран; поверх появляется главное обещание продукта.
 */
export function HeroBulb({ copy }: { copy: HeroCopy }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });

  // На телефоне лампочка висит над текстом, на широком экране — справа от него.
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
  const size = useTransform(scrollYProgress, [0, 0.7], [narrow ? 40 : 64, 1400]);
  const posX = useTransform(scrollYProgress, [0, 0.45], [narrow ? 50 : 74, 50]);
  const posY = useTransform(scrollYProgress, [0, 0.45], [narrow ? 18 : 56, 46]);
  // На телефоне лампочка наверху, где одно небо: поднимаем лес, чтобы в колбе были видны ели.
  const forestY = useTransform(scrollYProgress, [0, 0.6], [narrow ? "-34%" : "0%", "0%"]);
  const maskSize = useTransform(() => `auto ${size.get()}vh`);
  const maskPosition = useTransform(() => `${posX.get()}% ${posY.get()}%`);
  const glow = useTransform(scrollYProgress, [0, 0.35], [1, 0]);
  const filter = useTransform(() => `drop-shadow(0 0 ${36 * glow.get()}px rgb(255 176 96 / ${0.55 * glow.get()}))`);
  const zoom = useTransform(scrollYProgress, [0, 0.75], [1.35, 1]);

  const textOpacity = useTransform(scrollYProgress, [0, 0.22], [1, 0]);
  const textY = useTransform(scrollYProgress, [0, 0.3], [0, -80]);
  const statementOpacity = useTransform(scrollYProgress, [0.55, 0.75], [0, 1]);
  const statementY = useTransform(scrollYProgress, [0.55, 0.8], [40, 0]);

  return (
    <section ref={ref} className="relative h-[260svh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <motion.div className="absolute inset-0" style={{ filter }}>
          <motion.div
            className="absolute inset-0"
            style={{
              maskImage: BULB_MASK,
              WebkitMaskImage: BULB_MASK,
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
              maskSize,
              WebkitMaskSize: maskSize,
              maskPosition,
              WebkitMaskPosition: maskPosition,
            }}
          >
            <NightForest zoom={zoom} y={forestY} />
          </motion.div>
        </motion.div>

        <motion.div
          className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-center px-5 sm:px-8"
          style={{ opacity: textOpacity, y: textY }}
        >
          <div className="max-w-[min(36rem,100%)] pt-16 max-md:mt-[38svh] max-md:pt-0">
            <h1 className="font-display text-[clamp(3rem,8vw,6rem)] leading-[0.95] font-extrabold tracking-[-0.01em] text-snow">
              {copy.title}
            </h1>
            <p className="mt-5 font-display text-[clamp(1.6rem,3.6vw,2.6rem)] leading-tight font-bold text-snow">
              {copy.lead}
              <RotatingWord words={copy.words} />
            </p>
            <p className="mt-5 max-w-[42ch] text-lg leading-relaxed text-frost">{copy.sub}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/join" className="wood-btn wood-btn--primary">
                {copy.play}
              </Link>
              <Link href="/groups/new" className="wood-btn">
                {copy.gather}
              </Link>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center"
          style={{ opacity: statementOpacity, y: statementY }}
        >
          <div className="max-w-3xl">
            <p className="font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[1.02] font-extrabold text-snow [text-shadow:0_4px_30px_rgb(0_0_0/0.55)]">
              {copy.statement}
            </p>
            <p className="mx-auto mt-5 max-w-[46ch] text-lg text-[#dfe6f2] [text-shadow:0_2px_16px_rgb(0_0_0/0.6)]">{copy.statementSub}</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
