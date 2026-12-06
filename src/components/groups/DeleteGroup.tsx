"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

export function DeleteGroup({ groupId, name }: { groupId: string; name: string }) {
  const t = useTranslations("groupForm");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    const ok = await confirm({
      title: t("deleteTitle", { name }),
      confirmLabel: t("delete"),
      danger: true,
      requireText: name,
      requireLabel: t("deleteConfirm", { name }),
    });
    if (!ok) return;
    setPending(true);
    const { error: err } = await createClient().rpc("delete_group", { p_group_id: groupId });
    // При успехе кнопка занята до перехода: повторный клик отправлял запрос второй раз и показывал ошибку.
    if (err) {
      setPending(false);
      return setError(errorText(err));
    }
    router.push("/groups");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-2">
      {confirmDialog}
      <Button variant="danger" className="self-start" loading={pending} onClick={remove}>{t("delete")}</Button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
