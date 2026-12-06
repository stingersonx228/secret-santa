import type { CSSProperties } from "react";
import { cn } from "../ui/cn";

export type BulbState = "off" | "on" | "pulse";

export type Bulb = {
  id: string;
  /** Доступный текст лампочки, уже с состоянием: «Вишлист — заполнен». */
  label: string;
  state: BulbState;
  /** Подпись под лампочкой (необязательно). */
  caption?: string;
};

const PALETTE = ["var(--color-amber)", "var(--color-coral)", "var(--color-mint)", "var(--color-glow)"] as const;

const SPACING = 96;
const WIRE_TOP = 8;
const WIRE_LOW = 34;
const HEIGHT = 92;

/** Провод: дуга между соседними креплениями, лампочка висит в нижней точке дуги. */
export function wirePath(count: number): string {
  if (count <= 0) return "";
  const control = 2 * WIRE_LOW - WIRE_TOP;
  let d = `M 0 ${WIRE_TOP}`;
  for (let i = 0; i < count; i += 1) {
    const x = SPACING * (i + 0.5);
    const end = SPACING * (i + 1);
    d += ` Q ${x} ${control} ${end} ${WIRE_TOP}`;
  }
  return d;
}

export function Garland({
  bulbs,
  label,
  finale = false,
  className,
}: {
  bulbs: Bulb[];
  /** Общая подпись гирлянды для экранных чтецов. */
  label: string;
  /** Финал раскрытия: все лампочки загораются бегущей волной. */
  finale?: boolean;
  className?: string;
}) {
  const width = SPACING * bulbs.length;
  const hasCaptions = bulbs.some((b) => b.caption);

  return (
    <figure className={cn("garland w-full", finale && "garland--finale", className)} aria-label={label}>
      <svg
        viewBox={`0 0 ${width} ${HEIGHT}`}
        className="block h-auto w-full overflow-visible"
        aria-hidden
        focusable="false"
      >
        <defs>
          <radialGradient id="garland-glow">
            <stop offset="0%" stopColor="white" stopOpacity="0.9" />
            <stop offset="35%" stopColor="currentColor" stopOpacity="0.55" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path d={wirePath(bulbs.length)} fill="none" stroke="var(--color-wire-strong)" strokeWidth="2" />
        {bulbs.map((bulb, i) => {
          const x = SPACING * (i + 0.5);
          const lit = finale || bulb.state !== "off";
          const style = {
            color: PALETTE[i % PALETTE.length],
            "--bulb-index": i,
          } as CSSProperties;
          return (
            <g
              key={bulb.id}
              data-state={finale ? "on" : bulb.state}
              className={cn("garland-bulb", lit && "is-lit", !finale && bulb.state === "pulse" && "is-pulse")}
              style={style}
            >
              <circle className="garland-bulb__glow" cx={x} cy={WIRE_LOW + 22} r="30" fill="url(#garland-glow)" />
              <rect x={x - 5} y={WIRE_LOW - 4} width="10" height="9" rx="2" fill="var(--color-wire-strong)" />
              <path
                className="garland-bulb__glass"
                d={`M ${x} ${WIRE_LOW + 5} c 9 3 11 14 8 22 c -2 6 -5 9 -8 9 c -3 0 -6 -3 -8 -9 c -3 -8 -1 -19 8 -22 z`}
              />
              <ellipse cx={x - 3} cy={WIRE_LOW + 14} rx="2" ry="4" fill="white" opacity={lit ? 0.55 : 0.12} />
            </g>
          );
        })}
      </svg>
      <ol className="sr-only">
        {bulbs.map((bulb) => (
          <li key={bulb.id}>{bulb.label}</li>
        ))}
      </ol>
      {hasCaptions ? (
        <div aria-hidden className="grid" style={{ gridTemplateColumns: `repeat(${bulbs.length}, minmax(0, 1fr))` }}>
          {bulbs.map((bulb) => (
            <span
              key={bulb.id}
              className={cn(
                "min-w-0 truncate px-1 text-center text-xs leading-tight sm:text-sm",
                bulb.state === "off" && !finale ? "text-frost" : "text-snow",
              )}
            >
              {bulb.caption}
            </span>
          ))}
        </div>
      ) : null}
    </figure>
  );
}
