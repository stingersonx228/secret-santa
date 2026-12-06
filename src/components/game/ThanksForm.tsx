"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextArea } from "@/components/ui/TextArea";
import { useErrorText } from "@/components/useErrorText";
import { toJpeg } from "@/lib/images/toJpeg";
import { createClient } from "@/lib/supabase/client";

const MAX_BODY = 500;
const MAX_SOURCE = 15 * 1024 * 1024;

type Props = { chatId: string; userId: string; initialBody: string | null; initialPhotoUrl: string | null };

/** Получатель благодарит своего Санту: текст и необязательное фото. Санта увидит это у себя, имя Санты не раскрывается. */
export function ThanksForm({ chatId, userId, initialBody, initialPhotoUrl }: Props) {
  const t = useTranslations("game");
  const errorText = useErrorText();
  const router = useRouter();
  const [body, setBody] = useState(initialBody ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(initialPhotoUrl);
  const [hasPhoto, setHasPhoto] = useState(Boolean(initialPhotoUrl));
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ msg: string; error: boolean } | null>(null);
  const sent = initialBody !== null;

  const pick = (picked: File | undefined) => {
    setStatus(null);
    if (!picked) return;
    if (!picked.type.startsWith("image/") || picked.size > MAX_SOURCE) return setStatus({ msg: t("thanks.photoInvalid"), error: true });
    setFile(picked);
    setHasPhoto(true);
    setPreview(URL.createObjectURL(picked));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || text.length > MAX_BODY) return setStatus({ msg: t("thanks.bodyInvalid"), error: true });
    setPending(true);
    setStatus(null);
    const supabase = createClient();
    const path = `${userId}/${chatId}.jpg`;
    const fail = (msg: string) => {
      setPending(false);
      setStatus({ msg, error: true });
    };
    if (file) {
      // Ошибки фото отдельно: формат, который браузер не открыл (например HEIC), или сбой загрузки.
      let jpeg: Blob;
      try {
        jpeg = await toJpeg(file);
      } catch {
        return fail(t("thanks.photoFailed"));
      }
      const { error } = await supabase.storage.from("thanks").upload(path, jpeg, { contentType: "image/jpeg", upsert: true });
      if (error) return fail(t("thanks.photoFailed"));
    }
    const { error } = await supabase.rpc("send_thanks", { p_chat_id: chatId, p_body: text, p_photo_path: hasPhoto ? path : undefined });
    if (error) return fail(errorText(error));
    // Фото убрали: файл тоже удаляем, чтобы он не лежал в хранилище без дела.
    if (!hasPhoto && initialPhotoUrl) await supabase.storage.from("thanks").remove([path]);
    setFile(null);
    setPending(false);
    setStatus({ msg: t("thanks.sent"), error: false });
    router.refresh();
  };

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <h2 className="text-xl font-bold text-ink">{sent ? t("thanks.editTitle") : t("thanks.title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("thanks.lead")}</p>
        </div>
        <TextArea label={t("thanks.bodyLabel")} maxLength={MAX_BODY} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("thanks.bodyPlaceholder")} />
        {preview ? (
          <div className="flex flex-col gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- локальный предпросмотр или подписанная ссылка */}
            <img src={preview} alt={t("thanks.photoAlt")} className="max-h-72 w-full rounded-xl bg-night-high object-contain" />
            <button
              type="button"
              onClick={() => { setFile(null); setPreview(null); setHasPhoto(false); }}
              className="min-h-10 self-start rounded-full px-3 text-sm font-semibold text-snow hover:bg-night-high"
            >
              {t("thanks.removePhoto")}
            </button>
          </div>
        ) : null}
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-(--radius-control) px-4 text-sm font-semibold text-snow border border-dashed border-wire-strong hover:bg-night-high">
          {preview ? t("thanks.changePhoto") : t("thanks.addPhoto")}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => {
            pick(e.target.files?.[0]);
            // Сбрасываем выбор: иначе тот же файл после «Убрать фото» или ошибки повторно не выбирался.
            e.target.value = "";
          }} />
        </label>
        <Button type="submit" loading={pending}>{sent ? t("thanks.update") : t("thanks.send")}</Button>
        {status ? <p role={status.error ? "alert" : "status"} className={status.error ? "text-sm text-coral" : "text-sm text-mint"}>{status.msg}</p> : null}
      </form>
    </Card>
  );
}
