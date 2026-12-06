"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { DrawCeremony } from "./DrawCeremony";

const MIN_CEREMONY_MS = 2200;
const DONE_HOLD_MS = 900;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function DrawPanel({ groupId, feasible, participants }: { groupId: string; feasible: boolean; participants: number }) {
  const t = useTranslations("game");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [ceremony, setCeremony] = useState<"off" | "mixing" | "done">("off");
  const [error, setError] = useState<string | null>(null);

  async function handleDraw() {
    if (loading || !(await confirm({ title: t("draw.confirm"), confirmLabel: t("draw.cta") }))) return;
    setError(null);
    setLoading(true);
    setCeremony("mixing");
    // Церемония идёт не меньше двух секунд, даже если сервер ответил быстрее: это момент игры.
    const [{ error: rpcError }] = await Promise.all([
      createClient().rpc("run_draw", { p_group_id: groupId }),
      wait(MIN_CEREMONY_MS),
    ]);
    if (!rpcError || errorCode(rpcError) === "DRAW_ALREADY_DONE") {
      setCeremony("done");
      await wait(DONE_HOLD_MS);
      // Уже проведена (в том числе второй вкладкой или по расписанию): просто показываем итог.
      router.push(`/groups/${groupId}/gift`);
      router.refresh();
      return;
    }
    setCeremony("off");
    setLoading(false);
    setError(errorText(rpcError));
    // Состав или исключения могли измениться: страница пересчитает draw_check и назовёт, кому не хватает пары.
    if (errorCode(rpcError) === "DRAW_IMPOSSIBLE" || errorCode(rpcError) === "TOO_FEW_MEMBERS") router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      {confirmDialog}
      {ceremony !== "off" ? <DrawCeremony count={participants} done={ceremony === "done"} /> : null}
      {error ? <p role="alert" className="rounded-xl bg-berry-soft px-4 py-3 text-sm text-berry">{error}</p> : null}
      <Button onClick={handleDraw} loading={loading} loadingLabel={t("draw.running")} disabled={!feasible} size="lg" className="w-full">
        {t("draw.cta")}
      </Button>
    </div>
  );
}
