import type { CSSProperties, ReactNode } from "react";
import { cn } from "../ui/cn";
import { wrapGeometry, type WrapBulb, type WrapOptions } from "./wrap";

const COLORS = ["var(--color-amber)", "var(--color-coral)", "var(--color-mint)", "var(--color-glow)"] as const;

function Layer({
  paths,
  bulbs,
  front,
  className,
}: {
  paths: string[];
  bulbs: WrapBulb[];
  front: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0", front ? "z-20" : "z-0", className)}>
      <svg
        focusable="false"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="garland-wrap__wire absolute inset-0 h-full w-full overflow-visible"
      >
        <path
          d={paths.join(" ")}
          fill="none"
          stroke={front ? "var(--color-wire-front)" : "var(--color-wire-strong)"}
          strokeWidth={front ? 2.4 : 1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {bulbs.map((b) => (
        <span
          key={`${b.t}-${b.x}`}
          className={cn("bulb is-lit", !front && "bulb--back")}
          style={
            {
              left: `${b.x}%`,
              top: `${b.y}%`,
              color: COLORS[Math.round(b.t * 97) % COLORS.length],
              rotate: `${b.tilt}deg`,
              "--t": b.t,
              "--i": Math.round(b.t * 40),
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Гирлянда, обвитая вокруг содержимого: задние нити и лампочки — под текстом (видны между буквами),
 * передние — поверх. При входе провод протягивается слева направо, лампочки загораются по очереди.
 * `wide` — другие параметры витков от брейкпоинта sm (блок там обычно шире и ниже).
 */
export function GarlandWrap({
  children,
  className,
  delay = 0,
  wide,
  ...options
}: WrapOptions & { children: ReactNode; className?: string; delay?: number; wide?: Partial<WrapOptions> }) {
  const narrow = wrapGeometry(options);
  const broad = wide ? wrapGeometry({ ...options, ...wide }) : null;
  const narrowOnly = broad ? "sm:hidden" : undefined;
  return (
    <div
      className={cn("garland-wrap relative isolate", className)}
      style={{ "--wrap-delay": `${delay}s` } as CSSProperties}
    >
      <Layer paths={narrow.back} bulbs={narrow.bulbs.filter((b) => !b.front)} front={false} className={narrowOnly} />
      {broad && (
        <Layer paths={broad.back} bulbs={broad.bulbs.filter((b) => !b.front)} front={false} className="hidden sm:block" />
      )}
      <div className="relative z-10">{children}</div>
      <Layer paths={narrow.front} bulbs={narrow.bulbs.filter((b) => b.front)} front className={narrowOnly} />
      {broad && (
        <Layer paths={broad.front} bulbs={broad.bulbs.filter((b) => b.front)} front className="hidden sm:block" />
      )}
    </div>
  );
}
