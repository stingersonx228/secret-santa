"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { AVATAR_PRESETS, type AvatarPreset, avatarPresetSrc } from "@/lib/avatarPresets";
import { svgToJpeg } from "@/lib/images/svgToJpeg";
import { toJpeg } from "@/lib/images/toJpeg";
import { createClient } from "@/lib/supabase/client";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX = 2 * 1024 * 1024;

/** Общий путь для фото и готовых аватаров: CHECK в БД пускает только наш bucket и папку владельца. */
async function saveAvatar(userId: string, makeJpeg: () => Promise<Blob>): Promise<boolean> {
  const supabase = createClient();
  const path = `${userId}/avatar.jpg`;
  let jpeg: Blob;
  try {
    jpeg = await makeJpeg();
  } catch {
    return false;
  }
  const { error: upErr } = await supabase.storage.from("avatars").upload(path, jpeg, { upsert: true, contentType: "image/jpeg" });
  if (upErr) return false;
  // Новый адрес на каждую загрузку, иначе браузер покажет старую картинку из кеша.
  const publicUrl = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);
  return !dbErr;
}

export function AvatarUpload({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const t = useTranslations("profile");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<"file" | AvatarPreset | null>(null);
  const [picked, setPicked] = useState<AvatarPreset | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (makeJpeg: () => Promise<Blob>): Promise<boolean> => {
    const ok = await saveAvatar(userId, makeJpeg);
    if (!ok) { setError(t("avatarFailed")); return false; }
    router.refresh();
    return true;
  };

  const upload = async (file: File | undefined) => {
    if (!file || pending) return;
    if (!TYPES.has(file.type)) return setError(t("avatarType"));
    if (file.size > MAX) return setError(t("avatarSize"));
    setError(null);
    setPending("file");
    // Аватар публичный: пережимаем через canvas, чтобы стереть EXIF (в фото с телефона там геометка), как у фото благодарности.
    const ok = await save(() => toJpeg(file, 512));
    setPending(null);
    if (ok) setPicked(null);
  };

  const pick = async (preset: AvatarPreset) => {
    if (pending) return;
    setError(null);
    setPending(preset);
    const ok = await save(() => svgToJpeg(avatarPresetSrc(preset), 512));
    setPending(null);
    if (ok) setPicked(preset);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <Avatar name={name} url={url} size="lg" />
        <div className="flex flex-col gap-1">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" tabIndex={-1} aria-hidden
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              // Сбрасываем выбор: иначе после ошибки тот же файл повторно не выбирался.
              e.target.value = "";
            }} />
          <Button variant="secondary" loading={pending === "file"} disabled={pending !== null} onClick={() => input.current?.click()}>{t("avatarChange")}</Button>
          <p className="text-sm text-muted">{t("avatarHint")}</p>
        </div>
      </div>
      <fieldset className="flex flex-col gap-2" disabled={pending !== null}>
        <legend className="mb-2 text-sm font-medium text-muted">{t("avatarPresetsTitle")}</legend>
        <ul className="grid grid-cols-4 gap-3 sm:grid-cols-8">
          {AVATAR_PRESETS.map((preset) => {
            const selected = picked === preset;
            const busy = pending === preset;
            return (
              <li key={preset} className="flex justify-center">
                <button type="button" onClick={() => void pick(preset)} aria-pressed={selected} aria-busy={busy || undefined}
                  aria-label={t(`avatarPreset.${preset}`)} title={t(`avatarPreset.${preset}`)}
                  className={cn(
                    "relative size-14 rounded-full transition-[transform,opacity] duration-150 ease-out",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber",
                    "enabled:hover:scale-105 enabled:active:scale-95 disabled:cursor-not-allowed",
                    pending !== null && !busy && "opacity-50",
                    selected ? "ring-2 ring-amber ring-offset-2 ring-offset-night" : "ring-1 ring-line",
                  )}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- маленький статичный SVG, оптимизатор не нужен */}
                  <img src={avatarPresetSrc(preset)} alt="" width={56} height={56} className={cn("size-full rounded-full", busy && "animate-pulse")} />
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
