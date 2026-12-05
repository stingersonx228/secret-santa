"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

export function ReceivedToggle({ groupId, received }: { groupId: string; received: boolean }) {
  const t = useTranslations("game");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(received);

  function toggle() {
    startTransition(async () => {
      setOptimistic(!optimistic);
      const supabase = createClient();
      await supabase.rpc("set_received", { p_group_id: groupId, p_value: !optimistic });
      router.refresh();
    });
  }

  return (
    <button
      onClick={toggle}
      disabled={pending}
      aria-pressed={optimistic}
      className={`flex w-full items-center gap-3 rounded-(--radius-control) px-4 py-3 text-sm font-semibold transition-colors ${
        optimistic
          ? "bg-pine text-cream"
          : "bg-pine-soft text-pine hover:bg-pine/10"
      }`}
    >
      <span className="text-base">{optimistic ? "🎉" : "📦"}</span>
      {optimistic ? t("santa.receivedDone") : t("santa.receivedMark")}
    </button>
  );
}
