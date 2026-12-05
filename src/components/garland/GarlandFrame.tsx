import type { CSSProperties, ReactNode } from "react";
import { rng } from "../scene/geometry";
import { cn } from "../ui/cn";

const COLORS = ["var(--color-amber)", "var(--color-coral)", "var(--color-mint)", "var(--color-glow)"] as const;

type Point = { x: number; y: number };

/** Опорные точки по периметру петли (координаты в процентах блока) с лёгкой неровностью «от руки». */
export function frameAnchors(perSide: number, seed: number): Point[] {
  const rand = rng(seed);
  const j = () => (rand() - 0.5) * 3;
  const pts: Point[] = [];
  const L = 3;
  const R = 97;
  const T = 5;
  const B = 93;
  for (let i = 0; i < perSide; i += 1) pts.push({ x: L + ((R - L) * i) / perSide, y: T + j() });
  for (let i = 0; i < Math.max(1, Math.floor(perSide / 2)); i += 1)
    pts.push({ x: R + j(), y: T + ((B - T) * i) / Math.max(1, Math.floor(perSide / 2)) });
  for (let i = 0; i < perSide; i += 1) pts.push({ x: R - ((R - L) * i) / perSide, y: B + j() });
  for (let i = 0; i < Math.max(1, Math.floor(perSide / 2)); i += 1)
    pts.push({ x: L + j(), y: B - ((B - T) * i) / Math.max(1, Math.floor(perSide / 2)) });
  return pts;
}

/** Провод провисает «под тяжестью»: контрольная точка дуги смещена вниз. Лампочка — в середине дуги. */
export function frameGeometry(anchors: Point[]) {
  let d = "";
  const bulbs: Point[] = [];
  anchors.forEach((p0, i) => {
    const p2 = anchors[(i + 1) % anchors.length];
    const horizontal = Math.abs(p2.x - p0.x) > Math.abs(p2.y - p0.y);
    const c = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 + (horizontal ? 6 : 2.5) };
    if (i === 0) d += `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)}`;
    d += ` Q ${c.x.toFixed(2)} ${c.y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    bulbs.push({ x: 0.25 * p0.x + 0.5 * c.x + 0.25 * p2.x, y: 0.25 * p0.y + 0.5 * c.y + 0.25 * p2.y });
  });
  return { d, bulbs };
}

/** Петля гирлянды вокруг блока. Лампочки мерцают; при наведении/фокусе внутри — бегущий огонь. */
export function GarlandFrame({
  children,
  perSide = 6,
  seed = 1,
  className,
}: {
  children: ReactNode;
  perSide?: number;
  seed?: number;
  className?: string;
}) {
  const { d, bulbs } = frameGeometry(frameAnchors(perSide, seed));
  return (
    <div className={cn("garland-frame relative", className)}>
      <svg
        aria-hidden
        focusable="false"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      >
        <path d={d} fill="none" stroke="var(--color-wire-strong)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {bulbs.map((b, i) => (
          <span
            key={i}
            className="bulb is-lit"
            style={{ left: `${b.x}%`, top: `${b.y}%`, color: COLORS[i % COLORS.length], "--i": i } as CSSProperties}
          />
        ))}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
