import { firTree, stars } from "./geometry";

const SKY_STARS = stars(70, 1000, 520, 20261205);

function FirCluster({ seeds, mirrored = false }: { seeds: number[]; mirrored?: boolean }) {
  const trees = [
    { cx: 120, top: 120, h: 760, w: 300, fill: "#0d2624", seed: seeds[0] },
    { cx: 260, top: 300, h: 600, w: 250, fill: "#123230", seed: seeds[1] },
    { cx: 40, top: 360, h: 560, w: 230, fill: "#163a37", seed: seeds[2] },
  ];
  return (
    <svg
      viewBox="0 0 400 900"
      preserveAspectRatio="xMinYMax meet"
      className="h-full w-auto"
      style={mirrored ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden
      focusable="false"
    >
      {trees.map((t) => {
        const fir = firTree(t.cx, t.top, t.h, t.w, t.seed);
        return (
          <g key={t.seed}>
            <path d={fir.body} fill={t.fill} />
            <path d={fir.snow} fill="none" stroke="#dfe9ec" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      })}
    </svg>
  );
}

function DistantForest() {
  const trees = Array.from({ length: 26 }, (_, i) => {
    const fir = firTree(20 + i * 40 + (i % 3) * 7, 40 + ((i * 37) % 30), 110 + ((i * 53) % 40), 54, 900 + i);
    return <path key={i} d={fir.body} fill="#0e2427" />;
  });
  return (
    <svg viewBox="0 0 1060 220" preserveAspectRatio="xMidYMax slice" className="h-full w-full" aria-hidden focusable="false">
      {trees}
      <path d="M0 170 C 180 140 330 175 520 158 S 860 140 1060 162 V 220 H 0 Z" fill="#c9d8dc" fillOpacity="0.16" />
      <path d="M0 196 C 220 176 420 204 640 188 S 940 178 1060 192 V 220 H 0 Z" fill="#dfe9ec" fillOpacity="0.22" />
    </svg>
  );
}

function Cabin() {
  return (
    <svg viewBox="0 0 220 170" className="h-auto w-full overflow-visible" aria-hidden focusable="false">
      <defs>
        <radialGradient id="cabin-window-glow">
          <stop offset="0%" stopColor="#ffd88a" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#f5b54a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d="M-20 168 C 30 146 70 144 110 146 S 200 150 240 168 Z" fill="#dfe9ec" fillOpacity="0.18" />
      <circle cx="96" cy="104" r="46" fill="url(#cabin-window-glow)" />
      <path d="M128 40 v-22 h14 v34" fill="#24170f" />
      <path className="cabin-smoke" d="M135 14 c -6 -8 6 -12 0 -20 c -6 -8 6 -12 0 -20" fill="none" stroke="#a9bdb8" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
      <path d="M40 150 V 84 H 168 V 150 Z" fill="#2b1d16" />
      <path d="M40 98 H168 M40 112 H168 M40 126 H168 M40 140 H168" stroke="#3a281e" strokeWidth="2" />
      <path d="M28 88 L104 32 L180 88 Z" fill="#1c1410" />
      <path d="M28 88 L104 32 L180 88 L172 92 L104 42 L36 92 Z" fill="#eef3f1" fillOpacity="0.85" />
      <rect x="78" y="100" width="34" height="28" rx="3" fill="#f5b54a" />
      <path d="M95 100 V128 M78 114 H112" stroke="#2b1d16" strokeWidth="3" />
      <rect x="128" y="108" width="24" height="42" rx="2" fill="#1c1410" />
    </svg>
  );
}

/** Ночной зимний лес: небо, звёзды, дальний лес, ёлки по краям и домик с тёплым окном. Чисто декоративно. */
export function WinterScene() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#06111a_0%,#0b1a1f_55%,#10262b_100%)]" />
      <svg viewBox="0 0 1000 520" preserveAspectRatio="xMidYMin slice" className="absolute inset-x-0 top-0 h-[60%] w-full">
        {SKY_STARS.map((s) => (
          <circle key={s.id} cx={s.x} cy={s.y} r={s.r} fill="#eef3f1" opacity={s.o} />
        ))}
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-[34vh] min-h-48">
        <DistantForest />
      </div>
      <div className="absolute top-[13%] right-[5%] w-24 sm:top-[12%] sm:right-[9%] sm:w-40 lg:w-48">
        <Cabin />
      </div>
      <div className="absolute bottom-0 left-0 h-[62vh] -translate-x-1/3 sm:h-[82vh] sm:-translate-x-1/6">
        <FirCluster seeds={[11, 12, 13]} />
      </div>
      <div className="absolute right-0 bottom-0 h-[58vh] translate-x-1/3 sm:h-[78vh] sm:translate-x-1/6">
        <FirCluster seeds={[21, 22, 23]} mirrored />
      </div>
    </div>
  );
}
