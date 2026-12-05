/**
 * Детерминированная генерация иллюстраций сцены (ёлки, ветки).
 * Один и тот же seed даёт одну и ту же картинку на сервере и клиенте — без рассинхрона гидрации.
 */

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export type FirPaths = { body: string; snow: string };

/** Силуэт ели ярусами с неровным нижним краем и снежными шапками. */
export function firTree(cx: number, top: number, height: number, width: number, seed: number): FirPaths {
  const rand = rng(seed);
  const tiers = 6 + Math.floor(rand() * 3);
  let body = "";
  let snow = "";
  for (let i = 0; i < tiers; i += 1) {
    const t0 = i / tiers;
    const t1 = (i + 1.35) / tiers;
    const yTop = top + height * t0 * 0.92;
    const yBottom = top + Math.min(height * t1 * 0.92, height * 0.94);
    const half = (width / 2) * Math.min(1, 0.22 + t1 * 0.85);
    const teeth = 4 + Math.floor(rand() * 3);
    let d = `M ${r1(cx)} ${r1(yTop)} L ${r1(cx + half)} ${r1(yBottom)}`;
    for (let k = teeth; k >= 0; k -= 1) {
      const x = cx - half + (2 * half * k) / teeth;
      const lift = k % 2 === 0 ? 0 : (6 + rand() * 8) * (height / 400);
      d += ` L ${r1(x)} ${r1(yBottom - lift)}`;
    }
    body += `${d} Z `;
    const capW = half * (0.35 + rand() * 0.25);
    snow += `M ${r1(cx - capW * 0.6)} ${r1(yTop + (yBottom - yTop) * 0.3)} Q ${r1(cx)} ${r1(yTop - 2)} ${r1(cx + capW)} ${r1(yTop + (yBottom - yTop) * 0.38)} `;
  }
  const trunkW = width * 0.06;
  body += `M ${r1(cx - trunkW)} ${r1(top + height * 0.92)} h ${r1(trunkW * 2)} v ${r1(height * 0.08)} h ${r1(-trunkW * 2)} Z`;
  return { body: body.trim(), snow: snow.trim() };
}

export type BranchPaths = {
  bodies: string;
  stems: string;
  needlesDark: string;
  needlesMid: string;
  needlesLight: string;
};

/**
 * Еловая лапа, растущая от левого края вправо (для правой — зеркалим трансформом).
 * Каждая лапа — заполненный силуэт по кончикам иголок (плотная масса без просветов),
 * поверх — штрихи иголок трёх тонов. Иголки смотрят вперёд, к концу лапа сужается и провисает.
 */
export function firBranch(width: number, height: number, seed: number, count = 6): BranchPaths {
  const rand = rng(seed);
  const bodies: string[] = [];
  const stems: string[] = [];
  const buckets: [string[], string[], string[]] = [[], [], []];

  const bough = (x0: number, y0: number, len: number, angle: number, depth: number) => {
    const steps = Math.max(8, Math.floor(len / 9));
    const seg = len / steps;
    const reach = depth === 0 ? 46 : 30;
    let x = x0;
    let y = y0;
    let a = angle;
    let stem = `M ${r1(x)} ${r1(y)}`;
    const upper: string[] = [];
    const lower: string[] = [];
    for (let s = 0; s < steps; s += 1) {
      a += (rand() - 0.5) * 0.03 + 0.006;
      x += Math.cos(a) * seg;
      y += Math.sin(a) * seg;
      stem += ` L ${r1(x)} ${r1(y)}`;
      const taper = 1 - (s / steps) * 0.7;
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k += 1) {
          const len2 = reach * taper * (0.7 + rand() * 0.4) * (side === 1 ? 1.08 : 1);
          const na = a + side * (0.7 + rand() * 0.35);
          const ox = x - Math.cos(a) * seg * (k / 3);
          const oy = y - Math.sin(a) * seg * (k / 3);
          const tx = ox + Math.cos(na) * len2;
          const ty = oy + Math.sin(na) * len2;
          buckets[Math.floor(rand() * 3)].push(`M ${r1(ox)} ${r1(oy)} L ${r1(tx)} ${r1(ty)}`);
          if (k === 0) (side === -1 ? upper : lower).push(`${r1(tx)} ${r1(ty)}`);
        }
      }
      if (depth === 0 && s > 2 && s < steps - 4 && s % 5 === 0 && rand() > 0.25) {
        const side = s % 10 === 0 ? -1 : 1;
        bough(x, y, len * (0.22 + rand() * 0.1), a + side * (0.32 + rand() * 0.12), 1);
      }
    }
    bodies.push(`M ${r1(x0)} ${r1(y0)} L ${upper.join(" L ")} L ${r1(x)} ${r1(y)} L ${lower.reverse().join(" L ")} Z`);
    stems.push(stem);
  };

  for (let b = 0; b < count; b += 1) {
    const y0 = height * (0.03 + (b / Math.max(1, count - 1)) * 0.92) + (rand() - 0.5) * (height / count) * 0.3;
    bough(-12, y0, width * (0.9 + rand() * 0.2), 0.02 + (rand() - 0.5) * 0.14, 0);
  }

  return {
    bodies: bodies.join(" "),
    stems: stems.join(" "),
    needlesDark: buckets[0].join(" "),
    needlesMid: buckets[1].join(" "),
    needlesLight: buckets[2].join(" "),
  };
}

/** Точки звёзд на небе. */
export function stars(count: number, width: number, height: number, seed: number) {
  const rand = rng(seed);
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    x: r1(rand() * width),
    y: r1(rand() * height),
    r: r1(0.4 + rand() * 1.1),
    o: r1(0.25 + rand() * 0.6),
  }));
}
