"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { toJpeg } from "@/lib/images/toJpeg";
import { createClient } from "@/lib/supabase/client";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX = 2 * 1024 * 1024;

export function AvatarUpload({ userId, name, url }: { userId: string; name: string; url: string | null }) {
  const t = useTranslations("profile");
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.has(file.type)) return setError(t("avatarType"));
    if (file.size > MAX) return setError(t("avatarSize"));
    setError(null);
    setPending(true);
    const supabase = createClient();
    const path = `${userId}/avatar.jpg`;
    // Аватар публичный: пережимаем через canvas, чтобы стереть EXIF (в фото с телефона там геометка), как у фото благодарности.
    let jpeg: Blob;
    try {
      jpeg = await toJpeg(file, 512);
    } catch {
      setPending(false);
      return setError(t("avatarFailed"));
    }
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, jpeg, { upsert: true, contentType: "image/jpeg" });
    if (upErr) { setPending(false); return setError(t("avatarFailed")); }
    // Новый адрес на каждую загрузку, иначе браузер покажет старую картинку из кеша.
    const publicUrl = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);
    setPending(false);
    if (dbErr) return setError(t("avatarFailed"));
    router.refresh();
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} url={url} size="lg" />
      <div className="flex flex-col gap-1">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" tabIndex={-1} aria-hidden
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            // Сбрасываем выбор: иначе после ошибки тот же файл повторно не выбирался.
            e.target.value = "";
          }} />
        <Button variant="secondary" loading={pending} onClick={() => input.current?.click()}>{t("avatarChange")}</Button>
        <p className="text-sm text-muted">{t("avatarHint")}</p>
        {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
      </div>
    </div>
  );
}
