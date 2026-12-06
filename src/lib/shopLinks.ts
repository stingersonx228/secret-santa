/** Ссылки на поиск по маркетплейсам. Строятся на клиенте из названия идеи, на наш сервер ничего не уходит. */

export const SHOPS = ["kaspi", "wildberries", "ozon"] as const;
export type Shop = (typeof SHOPS)[number];

export type ShopLink = { shop: Shop; label: string; url: string };

const SHOP_LABELS: Record<Shop, string> = { kaspi: "Kaspi", wildberries: "Wildberries", ozon: "Ozon" };

const SHOP_URLS: Record<Shop, (q: string) => string> = {
  kaspi: (q) => `https://kaspi.kz/shop/search/?text=${q}`,
  wildberries: (q) => `https://www.wildberries.kz/catalog/0/search.aspx?search=${q}`,
  ozon: (q) => `https://ozon.kz/search/?text=${q}`,
};

export const MAX_QUERY_LENGTH = 80;

/** Буквы и цифры любых алфавитов, пробелы и немного безопасной пунктуации; остальное (кавычки, скобки, эмодзи) — в пробел. */
const DISALLOWED = /[^\p{L}\p{M}\p{N}\s\-+.,&]/gu;
const EDGE_PUNCT = /^[\s\-+.,&]+|[\s\-+.,&]+$/g;
/** Пояснение после тире или «, или …» (например «Плед — или что-то в том же духе») в поиске только мешает. */
const QUALIFIER = /\s[—–]\s|,\s*(?:или|немесе|or)\s/iu;

/** Чистит название идеи до поискового запроса: без кавычек и мусора, не длиннее MAX_QUERY_LENGTH символов. */
export function toSearchQuery(title: string): string {
  const normalized = title.normalize("NFC");
  const head = normalized.split(QUALIFIER)[0];
  const base = head.replace(DISALLOWED, "").trim() ? head : normalized;
  const cleaned = base.replace(DISALLOWED, " ").replace(/\s+/g, " ").replace(EDGE_PUNCT, "");
  const chars = Array.from(cleaned);
  if (chars.length <= MAX_QUERY_LENGTH) return cleaned;
  const cut = chars.slice(0, MAX_QUERY_LENGTH).join("");
  const lastSpace = cut.lastIndexOf(" ");
  const atWord = lastSpace > cut.length / 2 ? cut.slice(0, lastSpace) : cut;
  return atWord.replace(EDGE_PUNCT, "");
}

/** Ссылки на поиск идеи в Kaspi, Wildberries и Ozon. Пустой массив, если от названия ничего не осталось. */
export function buildShopLinks(title: string): ShopLink[] {
  const query = toSearchQuery(title);
  if (!query) return [];
  const encoded = encodeURIComponent(query);
  return SHOPS.map((shop) => ({ shop, label: SHOP_LABELS[shop], url: SHOP_URLS[shop](encoded) }));
}
