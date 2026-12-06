"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

export function DrawPanel({ groupId, feasible }: { groupId: string; feasible: boolean }) {
  const t = useTranslations("game");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDraw() {
    if (loading || !(await confirm({ title: t("draw.confirm"), confirmLabel: t("draw.cta") }))) return;
    setError(null);
    setLoading(true);
    const { error: rpcError } = await createClient().rpc("run_draw", { p_group_id: groupId });
    if (!rpcError || errorCode(rpcError) === "DRAW_ALREADY_DONE") {
      // Уже проведена (в том числе второй вкладкой или по расписанию): просто показываем итог.
      router.push(`/groups/${groupId}/gift`);
      router.refresh();
      return;
    }
    setLoading(false);
    setError(errorText(rpcError));
    // Состав или исключения могли измениться: страница пересчитает draw_check и назовёт, кому не хватает пары.
    if (errorCode(rpcError) === "DRAW_IMPOSSIBLE" || errorCode(rpcError) === "TOO_FEW_MEMBERS") router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {confirmDialog}
      {error ? <p role="alert" className="rounded-xl bg-berry-soft px-4 py-3 text-sm text-berry">{error}</p> : null}
      <Button onClick={handleDraw} loading={loading} loadingLabel={t("draw.running")} disabled={!feasible} size="lg" className="w-full">
        {t("draw.cta")}
      </Button>
    </div>
  );
}
