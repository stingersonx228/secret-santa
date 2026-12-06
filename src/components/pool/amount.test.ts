import { describe, expect, it } from "vitest";
import { isOpenStatus, parseAmount, percentOf } from "./amount";

describe("parseAmount", () => {
  it("accepts spaces, comma and up to two decimals", () => {
    expect(parseAmount("1 500,50")).toBe(1500.5);
    expect(parseAmount("1500.5")).toBe(1500.5);
    expect(parseAmount("20 000")).toBe(20000);
  });
  it("rejects zero, negatives, exponent, hex and extra decimals", () => {
    for (const raw of ["0", "0.00", "-5", "1e3", "0x10", "10.005", "", "abc", "1,2,3"]) expect(parseAmount(raw)).toBeNull();
  });
  it("respects the ceiling", () => {
    expect(parseAmount("10000000000")).toBeNull();
    expect(parseAmount("5001", 5000)).toBeNull();
    expect(parseAmount("5000", 5000)).toBe(5000);
  });
});

describe("percentOf", () => {
  it("clamps to 0–100 and survives zero target", () => {
    expect(percentOf(50, 200)).toBe(25);
    expect(percentOf(300, 200)).toBe(100);
    expect(percentOf(1, 0)).toBe(0);
  });
});

describe("isOpenStatus", () => {
  it("only collecting and collected accept changes", () => {
    expect(isOpenStatus("collecting")).toBe(true);
    expect(isOpenStatus("collected")).toBe(true);
    expect(isOpenStatus("bought")).toBe(false);
    expect(isOpenStatus("cancelled")).toBe(false);
  });
});
