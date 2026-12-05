import { describe, expect, it } from "vitest";
import { firBranch, firTree, rng, stars } from "./geometry";

describe("scene geometry", () => {
  it("is deterministic for the same seed (no hydration mismatch)", () => {
    expect(firTree(100, 0, 400, 160, 7)).toEqual(firTree(100, 0, 400, 160, 7));
    expect(firBranch(600, 900, 3)).toEqual(firBranch(600, 900, 3));
    expect(stars(10, 100, 100, 1)).toEqual(stars(10, 100, 100, 1));
  });

  it("differs between seeds", () => {
    expect(firTree(100, 0, 400, 160, 1).body).not.toEqual(firTree(100, 0, 400, 160, 2).body);
  });

  it("produces finite numbers only", () => {
    const { stems, needlesDark } = firBranch(600, 900, 11);
    expect(`${stems} ${needlesDark}`).not.toMatch(/NaN|Infinity/);
  });

  it("rng stays in [0, 1)", () => {
    const r = rng(42);
    for (let i = 0; i < 1000; i += 1) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
