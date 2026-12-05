"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

const nameSchema = z.string().trim().min(1).max(50);

/** Имя профиля: онбординг (с переходом дальше) и правка в профиле. */
export function NameForm({ userId, initial, next }: { userId: string; initial: string; next?: string }) {
  const t = useTranslations("profile");
  const errorText = useErrorText();
  const router = useRouter();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) return setError(t("nameInvalid"));
    setError(null);
    setPending(true);
    const { error: err } = await createClient().from("profiles").update({ display_name: parsed.data }).eq("id", userId);
    setPending(false);
    if (err) return setError(errorText(err));
    if (next) {
      router.replace(next);
    } else {
      setSaved(true);
    }
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field
        label={t("nameLabel")}
        value={name}
        maxLength={50}
        autoComplete="name"
        onChange={(e) => { setName(e.target.value); setSaved(false); }}
        error={error ?? undefined}
        hint={saved ? t("saved") : t("nameHint")}
        required
      />
      <Button type="submit" loading={pending}>{next ? t("continue") : t("save")}</Button>
    </form>
  );
}
