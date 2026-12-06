import { describe, expect, it } from "vitest";
import { MAX_QUERY_LENGTH, buildShopLinks, toSearchQuery } from "./shopLinks";

describe("toSearchQuery", () => {
  it("keeps Cyrillic as is", () => {
    expect(toSearchQuery("Настольная игра Каркассон")).toBe("Настольная игра Каркассон");
  });

  it("keeps Kazakh letters", () => {
    expect(toSearchQuery("Қазақша кітап: әңгімелер")).toBe("Қазақша кітап әңгімелер");
    expect(toSearchQuery("Үкі өрнекті шұлық, ғажап һәм ұнамды")).toBe("Үкі өрнекті шұлық, ғажап һәм ұнамды");
  });

  it("strips quotes, brackets, emoji and odd punctuation", () => {
    expect(toSearchQuery("«Кружка» \"Ho-ho-ho\" (термо) 🎄!!! <b>")).toBe("Кружка Ho-ho-ho термо b");
    expect(toSearchQuery("„Набор“ ‘чая’ `зелёного` #подарок @shop")).toBe("Набор чая зелёного подарок shop");
  });

  it("collapses whitespace and trims edge punctuation", () => {
    expect(toSearchQuery("  ...  Плед   \n  флисовый --  ")).toBe("Плед флисовый");
  });

  it("drops a trailing qualifier after a dash or a comma-or", () => {
    expect(toSearchQuery("Набор для каллиграфии — или что-то в том же духе")).toBe("Набор для каллиграфии");
    expect(toSearchQuery("Жылы плед — немесе соған ұқсас")).toBe("Жылы плед");
    expect(toSearchQuery("A cosy blanket, or something along those lines")).toBe("A cosy blanket");
    expect(toSearchQuery("Набор хорошего чая или кофе")).toBe("Набор хорошего чая или кофе");
    expect(toSearchQuery("Йо-йо")).toBe("Йо-йо");
    expect(toSearchQuery("— Плед")).toBe("Плед");
  });

  it("returns empty string when nothing meaningful is left", () => {
    expect(toSearchQuery(" «» ?! 🎁 ")).toBe("");
  });

  it("cuts long titles at a word boundary within the limit", () => {
    const long = "Очень длинное название подарка которое явно не помещается в поисковую строку маркетплейса целиком";
    const q = toSearchQuery(long);
    expect(Array.from(q).length).toBeLessThanOrEqual(MAX_QUERY_LENGTH);
    expect(long.startsWith(q)).toBe(true);
    expect(long.charAt(q.length)).toBe(" ");
  });

  it("hard-cuts a single very long word", () => {
    expect(Array.from(toSearchQuery("ә".repeat(200))).length).toBe(MAX_QUERY_LENGTH);
  });
});

describe("buildShopLinks", () => {
  it("builds Kaspi, Wildberries and Ozon search URLs with the encoded query", () => {
    const q = encodeURIComponent("Термокружка Ұлытау 450 мл");
    const links = buildShopLinks("Термокружка «Ұлытау» 450 мл");
    expect(links.map((l) => l.label)).toEqual(["Kaspi", "Wildberries", "Ozon"]);
    expect(links.map((l) => l.url)).toEqual([
      `https://kaspi.kz/shop/search/?text=${q}`,
      `https://www.wildberries.kz/catalog/0/search.aspx?search=${q}`,
      `https://ozon.kz/search/?text=${q}`,
    ]);
  });

  it("encodes symbols that would break the query string", () => {
    const links = buildShopLinks("Lego & Duplo + кубики 50%?#");
    const params = ["text", "search", "text"];
    links.forEach((link, i) => {
      const url = new URL(link.url);
      expect(link.url).not.toMatch(/\s/);
      expect(url.hash).toBe("");
      expect([...url.searchParams.keys()]).toEqual([params[i]]);
      expect(url.searchParams.get(params[i])).toBe("Lego & Duplo + кубики 50");
    });
  });

  it("only produces https links to the three marketplaces", () => {
    const urls = buildShopLinks("javascript:alert(1)").map((l) => new URL(l.url));
    expect(urls.every((u) => u.protocol === "https:")).toBe(true);
    expect(urls.map((u) => u.hostname)).toEqual(["kaspi.kz", "www.wildberries.kz", "ozon.kz"]);
  });

  it("returns no links for an empty query", () => {
    expect(buildShopLinks("«»")).toEqual([]);
  });
});
