"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

export function BoughtToggle({ groupId, bought }: { groupId: string; bought: boolean }) {
  const t = useTranslations("game");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimisticBought, setOptimistic] = useOptimistic(bought);

  function toggle() {
    startTransition(async () => {
      setOptimistic(!optimisticBought);
      const supabase = createClient();
      await supabase.rpc("set_bought", { p_group_id: groupId, p_value: !optimisticBought });
      router.refresh();
    });
  }

  return (
    <button
      onClick={toggle}
      disabled={pending}
      aria-pressed={optimisticBought}
      className={`flex w-full items-center gap-3 rounded-(--radius-control) px-4 py-3 text-sm font-semibold transition-colors ${
        optimisticBought
          ? "bg-pine text-cream"
          : "bg-pine-soft text-pine hover:bg-pine/10"
      }`}
    >
      <span className="text-base">{optimisticBought ? "✅" : "🛒"}</span>
      {optimisticBought ? t("gift.boughtDone") : t("gift.boughtMark")}
    </button>
  );
}
