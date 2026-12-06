/** Готовые праздничные аватары из public/avatars/presets. Выбранный копируется в Storage пользователя как обычная загрузка. */
export const AVATAR_PRESETS = [
  "reindeer",
  "snowman",
  "santa-hat",
  "gift",
  "fir-tree",
  "penguin",
  "gingerbread",
  "snow-owl",
] as const;

export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

export function isAvatarPreset(value: unknown): value is AvatarPreset {
  return typeof value === "string" && (AVATAR_PRESETS as readonly string[]).includes(value);
}

/** Адрес SVG на нашем же домене: same-origin не «пачкает» canvas, и toBlob работает. */
export function avatarPresetSrc(preset: AvatarPreset): string {
  if (!isAvatarPreset(preset)) throw new Error("unknown avatar preset");
  return `/avatars/presets/${preset}.svg`;
}
