"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

/** Действия организатора над участником: исключить (до жеребьёвки) и сделать организатором. */
export function MemberActions({ groupId, memberId, name, canRemove }: { groupId: string; memberId: string; name: string; canRemove: boolean }) {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: "remove" | "transfer") => {
    const question = kind === "remove" ? t("confirmRemove", { name }) : t("confirmTransfer", { name });
    const ok = await confirm({ title: question, confirmLabel: kind === "remove" ? t("remove") : t("makeOrganizer"), danger: kind === "remove" });
    if (!ok) return;
    setPending(kind);
    setError(null);
    const supabase = createClient();
    const { error: err } = kind === "remove"
      ? await supabase.rpc("remove_member", { p_group_id: groupId, p_member_id: memberId })
      : await supabase.rpc("transfer_ownership", { p_group_id: groupId, p_member_id: memberId });
    setPending(null);
    if (err) return setError(errorText(err));
    router.refresh();
  };

  return (
    <div className="flex flex-col items-end gap-1">
      {confirmDialog}
      <div className="flex gap-1">
        <Button variant="ghost" className="min-h-10 px-3 text-sm" loading={pending === "transfer"} aria-label={`${t("makeOrganizer")}: ${name}`} onClick={() => run("transfer")}>{t("makeOrganizer")}</Button>
        {canRemove ? <Button variant="ghost" className="min-h-10 px-3 text-sm text-berry" loading={pending === "remove"} aria-label={`${t("remove")}: ${name}`} onClick={() => run("remove")}>{t("remove")}</Button> : null}
      </div>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
