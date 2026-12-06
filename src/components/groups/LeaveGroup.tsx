"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

export function LeaveGroup({ groupId }: { groupId: string }) {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    if (!(await confirm({ title: t("confirmLeave"), confirmLabel: t("leave"), danger: true }))) return;
    setPending(true);
    const { error: err } = await createClient().rpc("leave_group", { p_group_id: groupId });
    // При успехе кнопка занята до перехода: повторный клик отправлял запрос второй раз и показывал ошибку.
    if (err) {
      setPending(false);
      return setError(errorText(err));
    }
    router.push("/groups");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-1">
      {confirmDialog}
      <Button variant="ghost" className="self-start text-berry" loading={pending} onClick={leave}>{t("leave")}</Button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
