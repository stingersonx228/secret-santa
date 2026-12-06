"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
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

  function toggle() {
    const next = !optimistic;
    setError(null);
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
        <span aria-hidden className="grid shrink-0 place-items-center">{optimistic ? onIcon : offIcon}</span>
        {optimistic ? onLabel : offLabel}
      </button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
