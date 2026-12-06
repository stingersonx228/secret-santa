"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/ui/Select";
import { setLocale } from "@/i18n/actions";
import { locales } from "@/i18n/config";
import { createClient } from "@/lib/supabase/client";

/** Язык интерфейса и писем: пишем в профиль (для писем) и в cookie (для интерфейса). */
export function LanguagePicker({ userId }: { userId: string }) {
  const t = useTranslations("profile");
  const tl = useTranslations("locale");
  const current = useLocale();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const change = async (value: string) => {
    setPending(true);
    // Сбой сети в серверном действии раньше оставлял список выключенным навсегда и падал необработанной ошибкой.
    try {
      const [, result] = await Promise.all([
        createClient().from("profiles").update({ locale: value }).eq("id", userId),
        setLocale(value),
      ]);
      if (result.ok) router.refresh();
    } catch (error) {
      console.error("language change failed", error);
    } finally {
      setPending(false);
    }
  };

  return (
    <Select label={t("language")} value={current} disabled={pending} onChange={(e) => change(e.target.value)}
      options={locales.map((l) => ({ value: l, label: tl(l) }))} />
  );
}
