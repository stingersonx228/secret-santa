"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

/** Демо общее для всех гостей: любой демо-герой может вернуть его в исходное состояние (не чаще раза в минуту). */
export function DemoBanner() {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = async () => {
    if (pending || !(await confirm({ title: t("demoResetConfirm"), confirmLabel: t("demoReset") }))) return;
    setPending(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("reset_demo");
    setPending(false);
    if (rpcError) return setError(errorText(rpcError));
    // Группы пересоздаются с новыми id: старая ссылка больше не ведёт никуда.
    router.replace("/groups");
    router.refresh();
  };

  return (
    <div className="mx-auto mt-1 flex w-full max-w-3xl flex-col gap-2 px-4 sm:px-6">
      {confirmDialog}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-night-high/70 py-1.5 pr-1.5 pl-4 ring-1 ring-wire">
        {/* basis вместо flex-1: на узком экране кнопка уходит на новую строку, а не сжимает текст в колонку. */}
        <p className="min-w-0 grow basis-44 text-sm text-frost">{t("demoBanner")}</p>
        <Button variant="ghost" className="min-h-10 shrink-0 px-3 text-sm" loading={pending} onClick={reset}>
          {t("demoReset")}
        </Button>
      </div>
      {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
    </div>
  );
}
