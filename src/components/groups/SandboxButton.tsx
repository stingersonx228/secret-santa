"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

const groupIdSchema = z.uuid();

/** Пробная группа: вы организатор, ещё 5 ботов с вишлистами. Повтор в течение минуты вернёт ту же группу. */
export function SandboxButton() {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    const { data, error: rpcError } = await createClient().rpc("create_sandbox");
    const parsed = groupIdSchema.safeParse(data);
    if (rpcError || !parsed.success) {
      setPending(false);
      return setError(errorText(rpcError));
    }
    // Кнопка занята до перехода: второй клик не создаёт вторую группу.
    router.push(`/groups/${parsed.data}`);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="secondary" loading={pending} disabled={pending} onClick={start}>
        {t("sandboxCreate")}
      </Button>
      <p className="text-sm text-muted">{t("sandboxHint")}</p>
      {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
    </div>
  );
}
