import { FOREST, VIEW_H, VIEW_W, seeded } from "./forest/firs";

const STARS = (() => {
  const rand = seeded(57);
  return Array.from({ length: 60 }, () => ({ x: rand() * VIEW_W, y: rand() * 520, r: 0.6 + rand() * 1.2, o: 0.3 + rand() * 0.5, d: (rand() * 5).toFixed(2) }));
})();

/**
 * Неподвижный ночной лес за экранами приложения: те же звёзды, луна, горы и ели, что на лендинге,
 * но без камеры и прокрутки, чтобы не мешать формам. Только звёзды тихо мерцают (CSS).
 */
// Кулисы елей по краям уменьшены: ели стоят у краёв экрана и не заходят за формы в центре.
const K = 0.5;

export function AppBackdrop() {
  const wing = FOREST.wings[0];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-[#070c17]">
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMax slice" className="size-full">
        <defs>
          <linearGradient id="appSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#070c17" />
            <stop offset="0.7" stopColor="#0f1a30" />
            <stop offset="1" stopColor="#16223a" />
          </linearGradient>
          <radialGradient id="appMoon">
            <stop offset="0" stopColor="#dfe7ff" stopOpacity="0.25" />
            <stop offset="1" stopColor="#dfe7ff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={VIEW_W} height={VIEW_H} fill="url(#appSky)" />
        {STARS.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#dbe4ff" opacity={s.o} className="forest-star" style={{ animationDelay: `${s.d}s` }} />
        ))}
        {/* Луна правее колонки контента (max-w-3xl): на 1024–1440 px она стояла прямо под вкладками группы. */}
        <circle cx={1380} cy={220} r={120} fill="url(#appMoon)" />
        <circle cx={1380} cy={220} r={22} fill="#f2efe4" opacity="0.75" />
        <path d={FOREST.ridgeFar} fill="#1b2741" />
        <path d={FOREST.ridgeNear} fill="#141e33" />
        <path d={FOREST.far.trees} fill="#0e1628" />
        <g transform={`translate(${VIEW_W - 1260 * K} ${VIEW_H * (1 - K)}) scale(${K})`}>
          <path d={wing.trees} fill="#0a1120" />
          <path d={wing.snow} fill="#9fb0c8" opacity="0.55" />
        </g>
        <g transform={`translate(${1260 * K} ${VIEW_H * (1 - K)}) scale(${-K} ${K})`}>
          <path d={wing.trees} fill="#0a1120" />
          <path d={wing.snow} fill="#9fb0c8" opacity="0.55" />
        </g>
      </svg>
      {/* Затемнение к центру: формы читаются, лес остаётся по краям. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(7_12_23/0.55),rgb(7_12_23/0.15)_70%)]" />
    </div>
  );
}
