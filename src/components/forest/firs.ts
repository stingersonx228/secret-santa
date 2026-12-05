/**
 * Процедурные силуэты зимнего леса для параллакс-слоёв. Детерминированы (один и тот же лес на сервере
 * и в браузере), считаются один раз при импорте. Система координат каждого слоя — 1600 × 900, низ = земля.
 */

export const VIEW_W = 1600;
export const VIEW_H = 900;

export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const f = (n: number) => n.toFixed(1);

type Rand = () => number;

/** Ель: ярусы веток с рваным краем и лёгким провисом; возвращает контур и шапки снега на ярусах. */
function fir(cx: number, base: number, h: number, w: number, rand: Rand, withSnow: boolean) {
  const tiers = 9 + Math.floor(rand() * 5);
  const left: string[] = [];
  const right: string[] = [];
  const snow: string[] = [];
  const trunkW = w * 0.05;
  left.push(`${f(cx - trunkW)},${f(base)}`);
  right.push(`${f(cx + trunkW)},${f(base)}`);
  const lowest = base - h * 0.08;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = lowest - (h * 0.92) * t;
    const tierH = (h * 0.92) / tiers;
    const half = (w / 2) * Math.pow(1 - t, 0.85);
    for (const side of [-1, 1]) {
      const reach = half * (0.72 + rand() * 0.5);
      const droop = tierH * (0.25 + rand() * 0.35);
      const tipX = cx + side * reach;
      const tipY = y + droop;
      const notchX = cx + side * reach * (0.28 + rand() * 0.12);
      const notchY = y - tierH * (0.55 + rand() * 0.2);
      // Между кончиком и выемкой — пара зубцов, чтобы край читался как хвоя, а не как треугольник.
      const midX = cx + side * reach * (0.62 + rand() * 0.1);
      const midY = y - tierH * (0.05 + rand() * 0.2);
      const pts = [`${f(tipX)},${f(tipY)}`, `${f(midX)},${f(midY)}`, `${f(notchX)},${f(notchY)}`];
      if (side < 0) left.push(...pts);
      else right.push(...pts);
      if (withSnow && rand() > 0.25) {
        // Снег лежит на верхней стороне ветки, от выемки почти до кончика.
        const sx = notchX + (tipX - notchX) * 0.08;
        const sy = notchY + (tipY - notchY) * 0.15;
        const ex = notchX + (tipX - notchX) * (0.7 + rand() * 0.25);
        const ey = notchY + (tipY - notchY) * 0.75;
        // Тонкая полоса снега вдоль ветки, с парой комков, а не дуга.
        const lift = tierH * (0.06 + rand() * 0.06);
        const mx = (sx + ex) / 2 + (rand() - 0.5) * (ex - sx) * 0.2;
        const my = (sy + ey) / 2;
        snow.push(
          `M${f(sx)},${f(sy)} Q${f((sx + mx) / 2)},${f((sy + my) / 2 - lift * 1.3)} ${f(mx)},${f(my - lift * 0.7)} Q${f((mx + ex) / 2)},${f((my + ey) / 2 - lift)} ${f(ex)},${f(ey)} L${f(ex - (ex - sx) * 0.04)},${f(ey + lift * 0.5)} Q${f(mx)},${f(my + lift * 0.6)} ${f(sx)},${f(sy + lift * 0.6)}Z`,
        );
      }
    }
  }
  const top = `${f(cx)},${f(base - h)}`;
  const outline = `M${left.join(" L")} L${top} L${right.reverse().join(" L")}Z`;
  return { outline, snow };
}

export type ForestLayer = { trees: string; snow: string };

/** Ряд елей: высота и ширина растут к переднему плану, у края кадра деревья гуще. */
function forestRow(seed: number, count: number, ground: number, hMin: number, hMax: number, withSnow: boolean): ForestLayer {
  const rand = seeded(seed);
  const trees: string[] = [];
  const snow: string[] = [];
  const xs = Array.from({ length: count }, (_, i) => (i + rand() * 0.9) * ((VIEW_W + 300) / count) - 150);
  // Перемешиваем порядок отрисовки (Фишер–Йетс), чтобы перекрытия выглядели случайно, но одинаково везде.
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  for (const x of xs) {
    const edge = Math.min(1, Math.abs(x - VIEW_W / 2) / (VIEW_W / 2));
    const h = hMin + (hMax - hMin) * (0.35 + 0.65 * rand()) * (0.75 + edge * 0.35);
    const w = h * (0.34 + rand() * 0.12);
    const base = ground + rand() * 18;
    const tree = fir(x, base, h, w, rand, withSnow);
    trees.push(tree.outline);
    snow.push(...tree.snow);
  }
  return { trees: trees.join(""), snow: snow.join("") };
}

/** Хребет гор вдали: ломаная с шумом, на вершинах снег. */
function ridge(seed: number, base: number, amp: number) {
  const rand = seeded(seed);
  const pts: string[] = [`0,${VIEW_H}`];
  let y = base;
  for (let x = 0; x <= VIEW_W; x += 40) {
    y += (rand() - 0.5) * amp * 0.5;
    y = Math.min(base + amp * 0.3, Math.max(base - amp, y));
    pts.push(`${x},${f(y)}`);
  }
  pts.push(`${VIEW_W},${VIEW_H}`);
  return `M${pts.join(" L")}Z`;
}



/** Кулиса: группа елей у одного края кадра (правая; левую получаем отражением). Ширина 1200, низ = земля. */
export const WING_W = 1200;
function wing(seed: number): ForestLayer {
  const rand = seeded(seed);
  const trees: string[] = [];
  const snow: string[] = [];
  const count = 7 + Math.floor(rand() * 3);
  const spots = Array.from({ length: count }, () => {
    const t = rand();
    return { x: 260 + t * 1000, t };
  }).sort((a, b) => a.t - b.t);
  for (const { x, t } of spots) {
    const h = 420 + t * 420 + rand() * 120;
    const tree = fir(x, VIEW_H + rand() * 12, h, h * (0.36 + rand() * 0.1), rand, true);
    trees.push(tree.outline);
    snow.push(...tree.snow);
  }
  return { trees: trees.join(""), snow: snow.join("") };
}

/** Ряд леса за табличкой во всю ширину. Ширина 3200, низ = земля. */
export const ROW_W = 3200;
function row(seed: number, count: number, hMin: number, hMax: number, withSnow: boolean): ForestLayer {
  const rand = seeded(seed);
  const trees: string[] = [];
  const snow: string[] = [];
  const xs = Array.from({ length: count }, (_, i) => (i + rand() * 0.9) * (ROW_W / count));
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  for (const x of xs) {
    const h = hMin + (hMax - hMin) * rand();
    const tree = fir(x, VIEW_H + rand() * 14, h, h * (0.34 + rand() * 0.12), rand, withSnow);
    trees.push(tree.outline);
    snow.push(...tree.snow);
  }
  return { trees: trees.join(""), snow: snow.join("") };
}

export const FOREST = {
  ridgeFar: ridge(11, 520, 160),
  ridgeNear: ridge(12, 600, 110),
  far: forestRow(21, 70, 690, 90, 170, false),
  wings: [wing(101), wing(102), wing(103), wing(104)],
  rows: [row(201, 34, 300, 560, true), row(202, 30, 320, 600, true), row(203, 36, 280, 520, true)],
} as const;
