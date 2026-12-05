"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";

const CODE = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

export function JoinByCode() {
  const t = useTranslations("groups");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = code.replace(/[\s-]/g, "").toUpperCase();
    if (!CODE.test(clean)) return setError(t("codeInvalid"));
    router.push(`/join/${clean}`);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
      <Field
        className="flex-1"
        label={t("joinCodeLabel")}
        value={code}
        maxLength={12}
        autoCapitalize="characters"
        onChange={(e) => { setCode(e.target.value); setError(null); }}
        error={error ?? undefined}
      />
      <Button type="submit" variant="secondary">{t("joinCta")}</Button>
    </form>
  );
}
