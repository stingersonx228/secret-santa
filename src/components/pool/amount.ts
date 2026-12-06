// Потолок как у бюджета группы и в базе (numeric(12,2), check в миграции group_pool).
export const MAX_AMOUNT = 9_999_999_999;

/**
 * «1 500,50» и «1500.5» → число; «1e3», «-5», «0», три знака после запятой → null.
 * Строгий разбор, а не Number(): иначе «1e3» или «0x10» молча станут суммой.
 */
export function parseAmount(raw: string, max = MAX_AMOUNT): number | null {
  const v = raw.replace(/[\s ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return n > 0 && n <= max ? n : null;
}

export type PoolStatus = "collecting" | "collected" | "bought" | "cancelled";
export const isOpenStatus = (s: string) => s === "collecting" || s === "collected";

/** Доля от цели в процентах для полоски: 0–100, без NaN при нулевой цели. */
export const percentOf = (part: number, target: number) =>
  target > 0 ? Math.min(100, Math.max(0, Math.round((part / target) * 100))) : 0;
