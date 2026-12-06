// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fallbackGiftIdeas, ideasSchema, type IdeaInput } from "./giftIdeas";

const base: IdeaInput = { items: [], doNotGift: "", sizes: "", budget: 10000, currency: "KZT", locale: "ru" };

describe("fallbackGiftIdeas", () => {
  it("даёт 3–5 идей, проходящих ту же схему, что и ответ модели", () => {
    const ideas = fallbackGiftIdeas({ ...base, items: [{ title: "Термокружка", comment: null, brand: null }] });
    expect(ideasSchema.safeParse({ ideas }).success).toBe(true);
    expect(ideas[0].title).toContain("Термокружка");
  });

  it("не предлагает то, что просили не дарить", () => {
    const ideas = fallbackGiftIdeas({ ...base, doNotGift: "Пледы, настольные игры" });
    expect(ideas.some((i) => /плед|настольн/i.test(i.title))).toBe(false);
  });

  it("укладывается в бюджет и пишет на языке интерфейса", () => {
    const ideas = fallbackGiftIdeas({ ...base, locale: "en", budget: 5000 });
    expect(ideas.every((i) => /KZT$/.test(i.price))).toBe(true);
    expect(ideas.some((i) => /blanket|board game/i.test(i.title))).toBe(true);
    const amounts = ideas.map((i) => Number(i.price.replace(/[^\d]/g, "")));
    expect(Math.max(...amounts)).toBeLessThanOrEqual(5000);
  });
});
