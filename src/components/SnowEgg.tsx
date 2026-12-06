"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/** Сколько длится снегопад и сколько снежинок максимум на экране. */
const DURATION_MS = 9000;
const MAX_FLAKES = 150;
const BURST = 45;
/** Последние полторы секунды снег не добавляется, а оставшийся тает. */
const FADE_MS = 1500;
/** При «уменьшить движение»: неподвижный снег, который просто показывается и гаснет. */
const STATIC_MS = 2600;

type Flake = { x: number; y: number; r: number; vy: number; drift: number; phase: number; o: number };

const makeFlake = (w: number, h: number, fromTop: boolean): Flake => ({
  x: Math.random() * w,
  y: fromTop ? -10 - Math.random() * 40 : Math.random() * h,
  r: 1.2 + Math.random() * 2.8,
  vy: 80 + Math.random() * 90,
  drift: 10 + Math.random() * 25,
  phase: Math.random() * Math.PI * 2,
  o: 0.55 + Math.random() * 0.4,
});

const drawFlake = (ctx: CanvasRenderingContext2D, f: Flake, x: number, fade = 1) => {
  ctx.globalAlpha = f.o * fade;
  ctx.beginPath();
  ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
  ctx.fill();
};

/**
 * Пасхалка: снежок в правом верхнем углу, под шапкой. Клик запускает снегопад над всей страницей,
 * повторный клик во время снегопада добавляет порцию снега и продлевает его.
 * Холст поверх страницы не ловит клики и не сдвигает вёрстку; убирается, когда снег закончился.
 */
export function SnowEgg() {
  const t = useTranslations("common");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flakes = useRef<Flake[]>([]);
  const endAt = useRef(0);
  const [mode, setMode] = useState<"off" | "falling" | "static">("off");

  const start = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setMode("static");
      return;
    }
    endAt.current = performance.now() + DURATION_MS;
    if (mode === "falling") {
      const w = window.innerWidth;
      const room = Math.max(0, MAX_FLAKES - flakes.current.length);
      for (let i = 0; i < Math.min(BURST, room); i++) flakes.current.push(makeFlake(w, 0, true));
      return;
    }
    flakes.current = [];
    setMode("falling");
  };

  useEffect(() => {
    if (mode === "off") return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      setMode("off");
      return;
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#f4f7ff";
    };
    resize();
    window.addEventListener("resize", resize);

    if (mode === "static") {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < 90; i++) {
        const f = makeFlake(w, h, false);
        drawFlake(ctx, f, f.x);
      }
      // Только прозрачность, без движения. Web Animations, а не CSS: глобальное правило reduced-motion
      // обнуляет CSS-переходы, а мягкое появление и угасание здесь и есть замена снегопаду.
      const fade = canvas.animate(
        [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
        { duration: STATIC_MS, easing: "ease-in-out", fill: "forwards" },
      );
      const timer = window.setTimeout(() => setMode("off"), STATIC_MS);
      return () => {
        fade.cancel();
        window.clearTimeout(timer);
        window.removeEventListener("resize", resize);
      };
    }

    let raf = 0;
    let last = performance.now();
    let spawnCarry = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const snowing = now < endAt.current - FADE_MS;
      // Новые снежинки появляются, пока идёт снег; в конце оставшиеся тают, а не висят до низа экрана.
      const fade = Math.min(1, Math.max(0, (endAt.current - now) / FADE_MS));
      if (snowing) {
        spawnCarry += dt * 40;
        while (spawnCarry >= 1 && flakes.current.length < MAX_FLAKES) {
          flakes.current.push(makeFlake(w, h, true));
          spawnCarry -= 1;
        }
        if (spawnCarry >= 1) spawnCarry = 0;
      }
      ctx.clearRect(0, 0, w, h);
      const alive: Flake[] = [];
      for (const f of flakes.current) {
        f.y += f.vy * dt;
        f.phase += dt * 1.4;
        if (f.y - f.r > h) continue;
        alive.push(f);
        drawFlake(ctx, f, f.x + Math.sin(f.phase) * f.drift, fade);
      }
      flakes.current = alive;
      if (fade === 0 || (!snowing && alive.length === 0)) {
        setMode("off");
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [mode]);

  return (
    <>
      <button
        type="button"
        onClick={start}
        aria-label={t("snow")}
        title={t("snow")}
        className="snow-egg fixed top-[calc(env(safe-area-inset-top)+5rem)] right-0.5 z-40 grid size-10 place-items-center rounded-full sm:right-2"
      >
        <span aria-hidden className="snow-egg__ball block size-6 rounded-full" />
      </button>
      {mode !== "off" ? (
        <canvas
          ref={canvasRef}
          aria-hidden
          className="pointer-events-none fixed inset-0 z-[60] size-full"
        />
      ) : null}
    </>
  );
}
