import { rng } from "../scene/geometry";

export type WrapBulb = {
  /** Позиция в процентах блока. */
  x: number;
  y: number;
  /** Доля пути от начала провода (0..1): по ней лампочки загораются по очереди. */
  t: number;
  front: boolean;
  /** Наклон лампочки в градусах (висит не идеально ровно). */
  tilt: number;
};

export type WrapGeometry = { back: string[]; front: string[]; bulbs: WrapBulb[] };

export type WrapOptions = {
  /** Сколько витков вокруг блока. */
  turns: number;
  /** Радиус витка по вертикали, в процентах высоты блока (50 = ровно по краю). */
  radius?: number;
  /** Наклон витка: насколько передняя нить смещена вправо относительно задней, в процентах ширины. */
  lean?: number;
  /** Насколько провод выходит за левый и правый край, в процентах ширины. */
  overhang?: number;
  /** Лампочек на виток. */
  bulbsPerTurn?: number;
  seed?: number;
};

const SAMPLES_PER_TURN = 48;
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Провод гирлянды, обвитый спиралью вокруг блока (ось спирали горизонтальна).
 * Точка спирали: x идёт слева направо, y = R·sin θ, глубина z = cos θ.
 * Отрезки с z > 0 — перед текстом, остальные — за ним. Передние лампочки ставим только
 * над и под текстом, чтобы они не закрывали буквы; задние выглядывают между буквами.
 */
export function wrapGeometry({
  turns,
  radius = 62,
  lean = 4,
  overhang = 5,
  bulbsPerTurn = 6,
  seed = 1,
}: WrapOptions): WrapGeometry {
  const rand = rng(seed);
  const total = Math.max(1, Math.round(turns * SAMPLES_PER_TURN));
  const theta0 = -Math.PI * (0.5 + rand() * 0.3);
  const span = Math.PI * 2 * turns;
  const turnScale = Array.from({ length: Math.ceil(turns) + 2 }, () => 0.9 + rand() * 0.16);

  const point = (i: number) => {
    const u = i / total;
    const theta = theta0 + span * u;
    const turn = Math.floor((theta - theta0) / (Math.PI * 2));
    const k = turnScale[Math.min(turn, turnScale.length - 1)];
    const z = Math.cos(theta);
    // лёгкий провис провода к низу каждой петли
    const sag = 3 * Math.max(0, Math.sin(theta));
    return {
      x: -overhang + (100 + overhang * 2) * u + lean * z,
      y: 50 + radius * k * Math.sin(theta) + sag,
      z,
      u,
      theta,
    };
  };

  const back: string[] = [];
  const front: string[] = [];
  let run: string[] = [];
  let runFront: boolean | null = null;
  let prev = point(0);

  const flush = () => {
    if (run.length > 1 && runFront !== null) (runFront ? front : back).push(`M ${run.join(" L ")}`);
  };

  for (let i = 0; i <= total; i += 1) {
    const p = point(i);
    const isFront = p.z > 0;
    if (runFront === null) runFront = isFront;
    if (isFront !== runFront) {
      // стык: общая точка на границе, чтобы нити не рвались
      const mid = `${r2((prev.x + p.x) / 2)} ${r2((prev.y + p.y) / 2)}`;
      run.push(mid);
      flush();
      run = [mid];
      runFront = isFront;
    }
    run.push(`${r2(p.x)} ${r2(p.y)}`);
    prev = p;
  }
  flush();

  const bulbs: WrapBulb[] = [];
  const count = Math.max(2, Math.round(turns * bulbsPerTurn));
  for (let b = 0; b < count; b += 1) {
    const i = Math.round(((b + 0.5) / count) * total);
    const p = point(i);
    const isFront = p.z > 0;
    // передняя лампочка посреди текста закрыла бы буквы — пропускаем
    if (isFront && Math.abs(Math.sin(p.theta)) < 0.55) continue;
    bulbs.push({ x: r2(p.x), y: r2(p.y), t: r2(p.u), front: isFront, tilt: Math.round((rand() - 0.5) * 30) });
  }

  return { back, front, bulbs };
}
