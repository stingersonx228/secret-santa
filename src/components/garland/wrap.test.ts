import { describe, expect, it } from "vitest";
import { wrapGeometry } from "./wrap";

describe("wrapGeometry", () => {
  it("is deterministic for the same options (no hydration mismatch)", () => {
    expect(wrapGeometry({ turns: 3, seed: 5 })).toEqual(wrapGeometry({ turns: 3, seed: 5 }));
  });

  it("splits the wire into front and back strands, one pair per turn", () => {
    const { front, back } = wrapGeometry({ turns: 3, seed: 1 });
    expect(front.length).toBeGreaterThanOrEqual(3);
    expect(back.length).toBeGreaterThanOrEqual(3);
    expect(Math.abs(front.length - back.length)).toBeLessThanOrEqual(1);
  });

  it("keeps front bulbs off the middle band where the text is", () => {
    const { bulbs } = wrapGeometry({ turns: 4, radius: 60, bulbsPerTurn: 12, seed: 9 });
    for (const b of bulbs.filter((x) => x.front)) {
      expect(Math.abs(b.y - 50)).toBeGreaterThan(60 * 0.9 * 0.55 - 1);
    }
  });

  it("orders bulbs along the wire and produces finite coordinates", () => {
    const { bulbs, front, back } = wrapGeometry({ turns: 2, seed: 3 });
    expect(bulbs.map((b) => b.t)).toEqual([...bulbs.map((b) => b.t)].sort((a, b) => a - b));
    expect(JSON.stringify({ bulbs, front, back })).not.toMatch(/NaN|Infinity|null/);
  });
});
