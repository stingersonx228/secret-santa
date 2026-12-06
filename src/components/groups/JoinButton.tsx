"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

export function JoinButton({ code }: { code: string }) {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const join = async () => {
    setPending(true);
    setError(null);
    const { data, error: err } = await createClient().rpc("join_group", { p_code: code });
    const groupId = data?.[0]?.group_id;
    // При успехе кнопка занята до перехода, чтобы второй клик не отправил вступление ещё раз.
    if (err || !groupId) {
      setPending(false);
      return setError(errorText(err));
    }
    router.push(`/groups/${groupId}`);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" loading={pending} onClick={join}>{t("joinConfirm")}</Button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
