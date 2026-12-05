/** Снимок заголовка (Gemini) и огоньки на нём: центры в пикселях исходника, найдены по яркости. */
export const HERO_PHOTO = { src: "/hero/title-ru.webp", width: 1376, height: 768 } as const;

const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [148, 384],
  [385, 160],
  [640, 392],
  [642, 258],
  [652, 326],
  [674, 322],
  [795, 412],
  [906, 331],
  [918, 310],
  [990, 348],
  [1033, 261],
  [1233, 491],
];

export type HeroLed = { id: number; left: string; top: string; on: string; tw: string };

/** Загораются слева направо, мерцают каждый в своём темпе. */
export const HERO_LEDS: HeroLed[] = SPOTS.map(([x, y], i) => ({
  id: i,
  left: `${((x / HERO_PHOTO.width) * 100).toFixed(2)}%`,
  top: `${((y / HERO_PHOTO.height) * 100).toFixed(2)}%`,
  on: `${(0.45 + (x / HERO_PHOTO.width) * 1.3).toFixed(2)}s`,
  tw: `${(1.7 + ((i * 7) % 5) * 0.42).toFixed(2)}s`,
}));
