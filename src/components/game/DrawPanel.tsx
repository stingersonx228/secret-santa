"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";

type Props = { groupId: string; feasible: boolean; participantCount: number };

export function DrawPanel({ groupId, feasible, participantCount }: Props) {
  const t = useTranslations("game");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDraw() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("run_draw", { p_group_id: groupId });
      if (rpcError) {
        setError(t(`errors.${rpcError.message}` as never, {}, { fallback: t("errors.UNKNOWN") }));
      } else {
        router.refresh();
        router.push(`/groups/${groupId}/gift`);
      }
    } finally {
      setLoading(false);
    }
  }

  if (participantCount < 3) {
    return <p className="text-muted text-sm">{t("draw.tooFew")}</p>;
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-xl bg-berry-soft px-4 py-3 text-sm text-berry-dark">{error}</p>
      )}
      <Button
        onClick={handleDraw}
        loading={loading}
        loadingLabel={t("draw.running")}
        disabled={!feasible}
        size="lg"
        className="w-full"
      >
        {t("draw.button")}
      </Button>
      {!feasible && (
        <p className="text-center text-xs text-muted">{t("draw.removeExclusions")}</p>
      )}
    </div>
  );
}
