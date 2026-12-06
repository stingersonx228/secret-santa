import { z } from "zod";
import { safeFetch, UnfurlError } from "./net";
import { cleanText, unfurledSchema, type Spec, type Unfurled } from "./parse";

// Wildberries отдаёт страницу товара только браузеру (антибот, HTTP 498), зато карточка лежит открытым JSON
// на их CDN basket-NN.wbbasket.ru. Номер хоста зависит от «тома» (артикул / 100 000); таблица сверена
// на артикулах от 150 до 600 млн 06.12.2026. Цены в открытом JSON нет: её участник впишет сам.

const HOST = /(^|\.)(wildberries\.(ru|kz|by|am|kg|uz|ge)|wb\.ru)$/i;

/** Артикул WB из ссылки вида /catalog/169684889/detail.aspx или null, если ссылка не на WB. */
export function wildberriesId(url: URL): number | null {
  if (!HOST.test(url.hostname)) return null;
  const nm = /\/catalog\/(\d{4,12})(\/|$)/.exec(url.pathname)?.[1];
  return nm ? Number(nm) : null;
}

// Верхние границы тома для хостов 01..30. Дальше шаг стабилен: 312 томов на хост.
const BOUNDS = [
  143, 287, 431, 719, 1007, 1061, 1115, 1169, 1313, 1601, 1655, 1919, 2045, 2189, 2405, 2621, 2837, 3053, 3269, 3485,
  3701, 3917, 4133, 4349, 4565, 4877, 5189, 5501, 5813, 6125,
];

export function basketHost(vol: number): number {
  const index = BOUNDS.findIndex((bound) => vol <= bound);
  if (index !== -1) return index + 1;
  return BOUNDS.length + Math.ceil((vol - BOUNDS[BOUNDS.length - 1]) / 312);
}

const cardSchema = z.object({
  imt_name: z.string().optional(),
  selling: z.object({ brand_name: z.string().nullish() }).partial().optional(),
  media: z.object({ photo_count: z.number().optional() }).partial().optional(),
  options: z.array(z.object({ name: z.string(), value: z.string() })).optional(),
});

const basket = (host: number, nm: number) => {
  const vol = Math.floor(nm / 100_000);
  const part = Math.floor(nm / 1000);
  return `https://basket-${String(host).padStart(2, "0")}.wbbasket.ru/vol${vol}/part${part}/${nm}`;
};

export async function unfurlWildberries(nm: number, signal: AbortSignal): Promise<Unfurled> {
  const guess = basketHost(Math.floor(nm / 100_000));
  // Если WB добавил хосты и таблица сдвинулась, карточка найдётся у соседа.
  for (const host of [guess, guess + 1, guess - 1, guess + 2].filter((h) => h >= 1)) {
    let raw: unknown;
    try {
      const page = await safeFetch(`${basket(host, nm)}/info/ru/card.json`, "json", signal);
      raw = JSON.parse(page.body.toString("utf8"));
    } catch (error) {
      if (error instanceof UnfurlError && error.reason === "http_404") continue;
      throw error;
    }
    const card = cardSchema.safeParse(raw);
    if (!card.success) throw new UnfurlError("bad_card");
    const specs: Spec[] = [];
    for (const option of card.data.options ?? []) {
      // Габариты упаковки покупателю не интересны.
      if (/упаковк/i.test(option.name)) continue;
      const name = cleanText(option.name, 60);
      const value = cleanText(option.value, 120);
      if (name && value) specs.push({ name, value });
      if (specs.length === 6) break;
    }
    const result = unfurledSchema.safeParse({
      title: cleanText(card.data.imt_name, 120),
      image_url: (card.data.media?.photo_count ?? 0) > 0 ? `${basket(host, nm)}/images/big/1.webp` : null,
      price: null,
      currency: null,
      brand: cleanText(card.data.selling?.brand_name, 80),
      specs,
      source: "site",
    });
    if (!result.success) throw new UnfurlError("bad_card");
    return result.data;
  }
  throw new UnfurlError("not_found");
}
