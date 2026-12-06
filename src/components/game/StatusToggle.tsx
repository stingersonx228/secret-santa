"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/components/ui/cn";
import { Burst } from "./Burst";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Props = {
  groupId: string;
  rpc: "set_bought" | "set_received";
  value: boolean;
  onLabel: string;
  offLabel: string;
  onIcon: ReactNode;
  offIcon: ReactNode;
};

/** Обратимый статус пары. Оптимистично переключается; при ошибке откатывается и объясняет почему. */
export function StatusToggle({ groupId, rpc, value, onLabel, offLabel, onIcon, offIcon }: Props) {
  const router = useRouter();
  const errorText = useErrorText();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(value);
  const [error, setError] = useState<string | null>(null);
  // Каждое «да» запускает вспышку заново: новый key у Burst.
  const [celebrate, setCelebrate] = useState(0);

  function toggle() {
    const next = !optimistic;
    setError(null);
    if (next) setCelebrate((n) => n + 1);
    startTransition(async () => {
      setOptimistic(next);
      const { error: rpcError } = await createClient().rpc(rpc, { p_group_id: groupId, p_value: next });
      if (rpcError) setError(errorText(rpcError));
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={optimistic}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-(--radius-control) px-4 py-3 text-left font-semibold transition-colors disabled:opacity-70",
          optimistic ? "bg-pine text-cream" : "bg-pine-soft text-pine hover:bg-night-high",
        )}
      >
        <span aria-hidden className="relative grid shrink-0 place-items-center">
          <motion.span
            key={optimistic ? "on" : "off"}
            className="grid place-items-center"
            initial={optimistic && celebrate ? { scale: 0.4, rotate: -30 } : false}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", bounce: 0.55, visualDuration: 0.45 }}
          >
            {optimistic ? onIcon : offIcon}
          </motion.span>
          {celebrate ? <Burst key={celebrate} count={12} radius={38} size={6} /> : null}
        </span>
        {optimistic ? onLabel : offLabel}
      </button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
