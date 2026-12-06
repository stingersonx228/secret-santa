import { describe, expect, it } from "vitest";
import { AVATAR_PRESETS, avatarPresetSrc, isAvatarPreset } from "./avatarPresets";

describe("avatar presets", () => {
  it("has 8 unique slug-safe ids", () => {
    expect(AVATAR_PRESETS).toHaveLength(8);
    expect(new Set(AVATAR_PRESETS).size).toBe(8);
    for (const id of AVATAR_PRESETS) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("recognises only known presets", () => {
    expect(isAvatarPreset("reindeer")).toBe(true);
    expect(isAvatarPreset("../secret")).toBe(false);
    expect(isAvatarPreset("")).toBe(false);
    expect(isAvatarPreset(42)).toBe(false);
  });

  it("builds a same-origin path", () => {
    expect(avatarPresetSrc("snow-owl")).toBe("/avatars/presets/snow-owl.svg");
    expect(() => avatarPresetSrc("x/../y" as never)).toThrow();
  });
});
