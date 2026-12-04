import { describe, expect, it } from "vitest";
import { defaultLocale, isLocale, negotiateLocale } from "./config";

describe("negotiateLocale", () => {
  it("falls back to the default locale without a header", () => {
    expect(negotiateLocale(null)).toBe(defaultLocale);
    expect(negotiateLocale("")).toBe(defaultLocale);
  });

  it("matches on the primary subtag", () => {
    expect(negotiateLocale("kk-KZ")).toBe("kk");
    expect(negotiateLocale("en-US,en;q=0.9")).toBe("en");
  });

  it("respects q-weights over order", () => {
    expect(negotiateLocale("en;q=0.3,kk;q=0.8,ru;q=0.5")).toBe("kk");
  });

  it("skips unsupported languages and q=0", () => {
    expect(negotiateLocale("de-DE,fr;q=0.9,en;q=0.1")).toBe("en");
    expect(negotiateLocale("en;q=0,de")).toBe(defaultLocale);
  });

  it("survives malformed input", () => {
    expect(negotiateLocale(";;,q=abc, ,")).toBe(defaultLocale);
  });
});

describe("isLocale", () => {
  it("accepts only supported locales", () => {
    expect(isLocale("kk")).toBe(true);
    expect(isLocale("de")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});
