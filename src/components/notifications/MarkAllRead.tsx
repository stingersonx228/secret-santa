"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

export function MarkAllRead() {
  const t = useTranslations("notifications");
  const errorText = useErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function markAll() {
    setPending(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("mark_notifications_read", {});
    setPending(false);
    if (rpcError) return setError(errorText(rpcError));
    router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" loading={pending} onClick={markAll}>{t("markAll")}</Button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
