"use client";

import { useEffect, useRef } from "react";
import { motion, type MotionValue } from "motion/react";
import { FOREST, VIEW_H, VIEW_W, seeded } from "./firs";

const STARS = (() => {
  const rand = seeded(91);
  return Array.from({ length: 160 }, () => ({
    x: rand() * VIEW_W,
    y: rand() * 560,
    r: 0.6 + rand() * 1.3,
    o: 0.35 + rand() * 0.6,
    d: (rand() * 6).toFixed(2),
  }));
})();

/**
 * Небо, луна, горы и дальний лес: «бесконечно далеко», поэтому за камерой не приближаются,
 * а только смещаются при поворотах головы.
 */
export function Sky({ x, y, scale }: { x: MotionValue<number>; y: MotionValue<number>; scale: MotionValue<number> }) {
  return (
    <motion.div aria-hidden className="absolute -inset-[8%]" style={{ x, y, scale }}>
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" className="size-full">
        <defs>
          <radialGradient id="moonHalo">
            <stop offset="0" stopColor="#dfe7ff" stopOpacity="0.32" />
            <stop offset="1" stopColor="#dfe7ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ridgeFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3b4c6d" />
            <stop offset="0.5" stopColor="#24324d" />
          </linearGradient>
          <linearGradient id="snowField" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#56688a" />
            <stop offset="0.35" stopColor="#8796b1" />
            <stop offset="1" stopColor="#c2cee0" />
          </linearGradient>
          <linearGradient id="horizonFog" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b3b5c" stopOpacity="0" />
            <stop offset="0.6" stopColor="#2b3b5c" stopOpacity="0.55" />
            <stop offset="1" stopColor="#1a2640" stopOpacity="1" />
          </linearGradient>
        </defs>
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#dbe4ff" opacity={s.o} className="forest-star" style={{ animationDelay: `${s.d}s` }} />
        ))}
        <circle cx={1180} cy={190} r={200} fill="url(#moonHalo)" />
        <circle cx={1180} cy={190} r={46} fill="#f2efe4" />
        <path d={FOREST.ridgeFar} fill="url(#ridgeFar)" />
        <path d={FOREST.ridgeNear} fill="#1c2840" />
        <path d={FOREST.far.trees} fill="#16223a" />
        <rect x={0} y={560} width={VIEW_W} height={340} fill="url(#horizonFog)" />
        {/* Снежная равнина до горизонта. */}
        <rect x={-400} y={700} width={VIEW_W + 800} height={600} fill="url(#snowField)" />
      </svg>
    </motion.div>
  );
}

/** Падающий снег поверх сцены: два плана хлопьев, ближние крупнее, мягче и быстрее. */
export function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rand = seeded(7);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const count = w < 640 ? 80 : 170;
    const flakes = Array.from({ length: count }, () => ({ x: rand(), y: rand(), z: rand(), phase: rand() * Math.PI * 2 }));

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const fl = flakes[i];
        fl.y += (0.025 + fl.z * 0.09) * dt;
        fl.phase += dt * (0.6 + fl.z);
        if (fl.y > 1.05) {
          fl.y = -0.05;
          fl.x = rand();
        }
        const x = (fl.x + Math.sin(fl.phase) * 0.01 * (0.5 + fl.z)) * w;
        const y = fl.y * h;
        const r = 0.8 + fl.z * fl.z * 3.6;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(235,242,255,${0.35 + fl.z * 0.5})`);
        g.addColorStop(1, "rgba(235,242,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}
