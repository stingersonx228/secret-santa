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

  const page = await safeFetch(url, "html", signal);
  const product = parseProduct(decodeBody(page.body, page.contentType), page.url);
  if (!product) throw new UnfurlError("no_product");
  return product;
}
