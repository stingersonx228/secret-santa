import { z } from "zod";

// Разбор страницы товара без браузера. Источники по убыванию надёжности:
// JSON-LD Product (так размечают Kaspi и большинство магазинов) → microdata → OpenGraph.
// Каждое поле берётся из лучшего источника, где оно есть. Голый <title> не берём: на заглушках антибота
// он превращается в «Доступ ограничен» вместо названия товара.

export const specSchema = z.object({ name: z.string().min(1).max(60), value: z.string().min(1).max(120) });

export const unfurledSchema = z.object({
  title: z.string().min(1).max(120),
  image_url: z.url({ protocol: /^https?$/ }).max(2000).nullable(),
  price: z.number().nonnegative().max(999_999_999_999).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  brand: z.string().min(1).max(80).nullable(),
  specs: z.array(specSchema).max(6),
  source: z.enum(["jsonld", "microdata", "og", "site"]),
});
export type Unfurled = z.infer<typeof unfurledSchema>;
export type Spec = z.infer<typeof specSchema>;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const ENTITY = /&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi;

/** HTML-сущности в текст. Дважды, потому что некоторые магазины кодируют повторно (Kaspi: «&amp;#43;»). */
export function decodeEntities(input: string): string {
  let text = input;
  for (let pass = 0; pass < 2 && ENTITY.test(text); pass += 1) {
    ENTITY.lastIndex = 0;
    text = text.replace(ENTITY, (_, code: string) => {
      if (code[0] !== "#") return NAMED[code.toLowerCase()];
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    });
  }
  return text;
}

/** Чистый короткий текст или null. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = decodeEntities(String(value)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** «12 990 ₸», «1 299,90», «399794», 49.5 → число; иначе null. */
export function normalizePrice(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 && value < 1e12 ? Math.round(value * 100) / 100 : null;
  if (typeof value !== "string") return null;
  let s = value.replace(/[\s  ']/g, "").replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) {
    // Запятая последняя: десятичная, если после неё 1–2 цифры, иначе разделитель тысяч.
    s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else {
    s = s.replace(/,/g, "");
    if ((s.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  }
  return normalizePrice(Number(s));
}

const SYMBOLS: Array<[RegExp, string]> = [
  [/₸|тг|тенге|tenge/i, "KZT"],
  [/₽|руб|^rur$/i, "RUB"],
  [/€|eur/i, "EUR"],
  [/\$|usd/i, "USD"],
];

/** Код валюты ISO 4217 из кода или символа. */
export function normalizeCurrency(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (/^RUR$/i.test(v)) return "RUB";
  if (/^[A-Za-z]{3}$/.test(v)) return v.toUpperCase();
  for (const [pattern, code] of SYMBOLS) if (pattern.test(v)) return code;
  return null;
}

function absoluteUrl(value: unknown, base: URL): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(decodeEntities(value.trim()), base);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const href = url.toString();
    return href.length <= 2000 ? href : null;
  } catch {
    return null;
  }
}

type Partial = { title?: string | null; image_url?: string | null; price?: number | null; currency?: string | null; brand?: string | null; specs?: Spec[] };

function toSpecs(list: Array<{ name: unknown; value: unknown }>): Spec[] {
  const specs: Spec[] = [];
  for (const item of list) {
    const name = cleanText(item.name, 60);
    const value = cleanText(Array.isArray(item.value) ? item.value.join(", ") : item.value, 120);
    if (name && value && !specs.some((s) => s.name === name)) specs.push({ name, value });
    if (specs.length === 6) break;
  }
  return specs;
}

// ---------- JSON-LD ----------

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const isObject = (v: unknown): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);
const asArray = (v: Json | undefined): Json[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

function isProduct(node: JsonObject) {
  return asArray(node["@type"]).some((t) => typeof t === "string" && /(^|\/)(Product|ProductGroup|IndividualProduct)$/.test(t));
}

function findProducts(node: Json, out: JsonObject[], depth = 0) {
  if (depth > 6) return;
  if (Array.isArray(node)) for (const item of node) findProducts(item, out, depth + 1);
  else if (isObject(node)) {
    if (isProduct(node)) out.push(node);
    for (const key of ["@graph", "mainEntity", "itemListElement", "item"]) if (key in node) findProducts(node[key], out, depth + 1);
  }
}

function firstImage(value: Json | undefined, base: URL): string | null {
  for (const item of asArray(value)) {
    const candidate = isObject(item) ? (item.url ?? item.contentUrl) : item;
    const url = absoluteUrl(candidate, base);
    if (url) return url;
  }
  return null;
}

function fromJsonLd(html: string, base: URL): Partial | null {
  const products: JsonObject[] = [];
  for (const match of html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      findProducts(JSON.parse(match[1].trim()) as Json, products);
    } catch {
      // Битый JSON у магазинов встречается часто (Kaspi: хлебные крошки). Пропускаем блок.
    }
  }
  const product = products.find((p) => typeof p.name === "string") ?? products[0];
  if (!product) return null;

  let price: number | null = null;
  let currency: string | null = null;
  for (const offer of asArray(product.offers).flatMap((o) => (isObject(o) && o.offers ? asArray(o.offers) : [o]))) {
    if (!isObject(offer)) continue;
    const spec = isObject(offer.priceSpecification) ? offer.priceSpecification : null;
    const value = normalizePrice(offer.price ?? offer.lowPrice ?? spec?.price ?? null);
    if (value === null) continue;
    price = value;
    currency = normalizeCurrency(offer.priceCurrency ?? spec?.priceCurrency ?? null);
    break;
  }
  const brand = isObject(product.brand) ? product.brand.name : asArray(product.brand)[0];
  const props = asArray(product.additionalProperty).filter(isObject).map((p) => ({ name: p.name, value: p.value }));
  return {
    title: cleanText(product.name, 120),
    image_url: firstImage(product.image, base),
    price,
    currency,
    brand: cleanText(isObject(brand) ? brand.name : brand, 80),
    specs: toSpecs(props),
  };
}

// ---------- microdata и meta ----------

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

function fromMicrodata(html: string, base: URL): Partial | null {
  if (!/itemtype=["']?https?:\/\/schema\.org\/Product/i.test(html)) return null;
  const found: Record<string, string> = {};
  for (const match of html.matchAll(/<([a-z0-9]+)\b[^>]*\sitemprop=["']?([\w]+)["']?[^>]*>([^<]{0,300})/gi)) {
    const [tag, , prop, text] = match;
    const key = prop.toLowerCase();
    if (found[key]) continue;
    const value = attr(tag, "content") ?? attr(tag, "src") ?? attr(tag, "href") ?? text;
    if (value?.trim()) found[key] = value;
  }
  return {
    title: cleanText(found.name, 120),
    image_url: absoluteUrl(found.image, base),
    price: normalizePrice(found.price ?? found.lowprice),
    currency: normalizeCurrency(found.pricecurrency),
    brand: cleanText(found.brand, 80),
  };
}

function metaMap(html: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attr(match[0], "property") ?? attr(match[0], "name") ?? "").toLowerCase();
    const content = attr(match[0], "content");
    if (key && content !== null && !map.has(key)) map.set(key, content);
  }
  return map;
}

function fromOpenGraph(html: string, base: URL): Partial {
  const meta = metaMap(html);
  return {
    title: cleanText(meta.get("og:title") ?? meta.get("twitter:title"), 120),
    image_url: absoluteUrl(meta.get("og:image:secure_url") ?? meta.get("og:image") ?? meta.get("twitter:image"), base),
    price: normalizePrice(meta.get("product:price:amount") ?? meta.get("og:price:amount")),
    currency: normalizeCurrency(meta.get("product:price:currency") ?? meta.get("og:price:currency")),
    brand: cleanText(meta.get("product:brand") ?? meta.get("og:brand"), 80),
  };
}

/** Товар со страницы или null, если даже названия не нашлось. */
export function parseProduct(html: string, pageUrl: URL): Unfurled | null {
  const sources: Array<[Unfurled["source"], Partial | null]> = [
    ["jsonld", fromJsonLd(html, pageUrl)],
    ["microdata", fromMicrodata(html, pageUrl)],
    ["og", fromOpenGraph(html, pageUrl)],
  ];
  const pick = <K extends keyof Partial>(key: K) => sources.map(([, p]) => p?.[key]).find((v) => v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0));
  const titled = sources.find(([, p]) => p?.title);
  if (!titled) return null;
  // Цена и валюта берутся из одного источника, иначе «399794 USD» из чужих полей.
  // Цена 0 бывает только у заглушек и главных страниц, а не у подарка.
  const priced = sources.find(([, p]) => typeof p?.price === "number" && p.price > 0)?.[1];
  const result = unfurledSchema.safeParse({
    title: titled[1]!.title,
    image_url: pick("image_url") ?? null,
    price: priced?.price ?? null,
    currency: priced?.currency ?? null,
    brand: pick("brand") ?? null,
    specs: pick("specs") ?? [],
    source: titled[0],
  });
  return result.success ? result.data : null;
}
