import { describe, expect, it } from "vitest";
import { basketHost, wildberriesId } from "./wildberries";

describe("wildberriesId", () => {
  it.each([
    ["https://www.wildberries.ru/catalog/169684889/detail.aspx", 169684889],
    ["https://wildberries.kz/catalog/400000000/detail.aspx?size=1", 400000000],
    ["https://www.wildberries.ru/brands/apple", null],
    ["https://wildberries.ru.evil.example/catalog/169684889/detail.aspx", null],
    ["https://kaspi.kz/catalog/169684889/", null],
  ])("%s → %s", (url, expected) => expect(wildberriesId(new URL(url))).toBe(expected));
});

describe("basketHost", () => {
  // Сверено с живым CDN 06.12.2026.
  it.each([[1696, 12], [1500, 10], [2500, 16], [3000, 18], [3500, 21], [4000, 23], [4500, 25], [5000, 27], [5500, 28], [6000, 30]])(
    "том %s → basket-%s",
    (vol, host) => expect(basketHost(vol)).toBe(host),
  );
});
