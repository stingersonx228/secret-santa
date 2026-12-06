import { checkUrl, decodeBody, safeFetch, UnfurlError } from "./net";
import { parseProduct, type Unfurled } from "./parse";
import { unfurlWildberries, wildberriesId } from "./wildberries";

export { UnfurlError } from "./net";
export type { Unfurled } from "./parse";

const TIMEOUT_MS = 5000;

/** Карточка товара по ссылке. Бросает UnfurlError, если страница закрыта, не товар или не открылась за 5 секунд. */
export async function unfurl(raw: string): Promise<Unfurled> {
  const url = checkUrl(raw);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const nm = wildberriesId(url);
  if (nm !== null) return unfurlWildberries(nm, signal);

  try {
    const page = await safeFetch(url, "html", signal);
    const product = parseProduct(decodeBody(page.body, page.contentType), page.url);
    if (!product) throw new UnfurlError("no_product");
    return product;
  } catch (error) {
    if (!RELAY_HOSTS.test(url.hostname)) throw error;
    return viaRelay(url);
  }
}

// Kaspi отвечает серверам дата-центров 429 со страницей антибота. Для него одного идём через публичный
// ридер страниц r.jina.ai: он отдаёт исходный HTML, а разбираем его мы сами. Наружу уходит только ссылка
// на товар, никаких данных пользователя.
const RELAY_HOSTS = /(^|\.)kaspi\.kz$/i;
const RELAY_TIMEOUT_MS = 12_000;

async function viaRelay(url: URL) {
  const page = await safeFetch(`https://r.jina.ai/${url.toString()}`, "relay", AbortSignal.timeout(RELAY_TIMEOUT_MS), {
    "X-Return-Format": "html",
  });
  const product = parseProduct(page.body.toString("utf8"), url);
  if (!product) throw new UnfurlError("no_product");
  return product;
}
