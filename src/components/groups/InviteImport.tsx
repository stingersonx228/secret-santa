"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/TextArea";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

// Те же пределы, что в import_group_invites: проверяем заранее, чтобы не гонять на сервер заведомо лишнее.
const MAX_ROWS = 500;
const MAX_CHARS = 100_000;
const MAX_FILE = 200 * 1024;

const resultSchema = z.object({
  added: z.number(),
  already_member: z.number(),
  already_invited: z.number(),
  duplicates: z.number(),
  errors: z.array(z.object({ line: z.number(), reason: z.enum(["email", "name", "format"]) })),
});
type Result = z.infer<typeof resultSchema>;

const SHOWN_ERRORS = 10;

/** Импорт списка «Имя; почта»: вставка текста или CSV. Разбирает и проверяет сервер, здесь только пределы. */
export function InviteImport({ groupId }: { groupId: string }) {
  const t = useTranslations("invites");
  const errorText = useErrorText();
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const readFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE) return setError(t("fileTooBig"));
    try {
      setText(await file.text());
      setError(null);
    } catch {
      setError(t("fileUnreadable"));
    }
  };

  const submit = async () => {
    const rows = text.split(/\r?\n|\r/).filter((l) => l.trim() !== "").length;
    const check = z.string().trim().min(1, t("empty")).max(MAX_CHARS, t("tooManyRows", { count: rows })).safeParse(text);
    if (!check.success) return setError(check.error.issues[0]?.message ?? t("empty"));
    if (rows > MAX_ROWS) return setError(t("tooManyRows", { count: rows }));
    setPending(true);
    setError(null);
    setResult(null);
    const { data, error: err } = await createClient().rpc("import_group_invites", { p_group_id: groupId, p_text: text });
    setPending(false);
    if (err) return setError(errorText(err));
    const parsed = resultSchema.safeParse(data?.[0]);
    if (!parsed.success) return setError(errorText(null));
    setResult(parsed.data);
    // При ошибках текст остаётся: номера строк в итоге указывают на него, после правки повторы не задвоятся.
    if (parsed.data.errors.length === 0) setText("");
    router.refresh();
  };

  const reason = (r: Result["errors"][number]["reason"]) =>
    r === "email" ? t("reasonEmail") : r === "name" ? t("reasonName") : t("reasonFormat");

  return (
    <div className="flex flex-col gap-3">
      <TextArea
        label={t("textLabel")}
        hint={t("textHint")}
        placeholder={t("placeholder")}
        value={text}
        rows={8}
        onChange={(e) => setText(e.target.value)}
        className="[&_textarea]:font-mono [&_textarea]:text-sm"
        spellCheck={false}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button loading={pending} onClick={submit}>{t("submit")}</Button>
        <label className="inline-flex min-h-12 cursor-pointer items-center rounded-(--radius-control) px-4 font-semibold text-snow ring-1 ring-wire-strong hover:bg-night-high focus-within:ring-2 focus-within:ring-amber">
          {t("fileLabel")}
          <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={readFile} />
        </label>
      </div>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
      {result ? (
        <div role="status" className="flex flex-col gap-1 rounded-xl bg-pine-soft px-4 py-3 text-sm text-ink">
          <p className="font-semibold">{t("resultTitle")}</p>
          <p>{t("resultAdded", { count: result.added })}</p>
          {result.already_member > 0 ? <p>{t("resultMember", { count: result.already_member })}</p> : null}
          {result.already_invited > 0 ? <p>{t("resultInvited", { count: result.already_invited })}</p> : null}
          {result.duplicates > 0 ? <p>{t("resultDuplicates", { count: result.duplicates })}</p> : null}
          {result.errors.length > 0 ? (
            <>
              <p className="text-berry">{t("resultErrors", { count: result.errors.length })}</p>
              <ul className="list-inside list-disc text-berry">
                {result.errors.slice(0, SHOWN_ERRORS).map((e) => (
                  <li key={e.line}>{t("errorLine", { line: e.line, reason: reason(e.reason) })}</li>
                ))}
                {result.errors.length > SHOWN_ERRORS ? <li>{t("moreErrors", { count: result.errors.length - SHOWN_ERRORS })}</li> : null}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
