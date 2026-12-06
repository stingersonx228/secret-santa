"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Props = {
  groupId: string;
  status: string;
  isOrganizer: boolean;
  exchangePassed: boolean;
  /** Песочница общего демо-героя: её видят все гости, вошедшие этим героем, «видите только вы» здесь неправда. */
  sharedAccount?: boolean;
};

/** Личная пробная группа: подсказывает следующий шаг и умеет перемотать время ко дню вручения. */
export function SandboxBanner({ groupId, status, isOrganizer, exchangePassed, sharedAccount = false }: Props) {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const skip = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("sandbox_skip_to_exchange", { p_group_id: groupId });
    setPending(false);
    if (rpcError) return setError(errorText(rpcError));
    router.push(`/groups/${groupId}/reveal`);
    router.refresh();
  };

  return (
    <div className="mx-auto mt-1 flex w-full max-w-3xl flex-col gap-2 px-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-night-high/70 py-1.5 pr-1.5 pl-4 ring-1 ring-wire">
        <p className="min-w-0 grow basis-44 text-sm text-frost">{t(sharedAccount ? "sandboxBannerShared" : "sandboxBanner")}</p>
        {isOrganizer && status === "open" ? (
          <Link href={`/groups/${groupId}/draw`} className={buttonClasses("ghost", "md", "min-h-10 shrink-0 px-3 text-sm")}>
            {t("sandboxDraw")}
          </Link>
        ) : null}
        {isOrganizer && status === "drawn" && !exchangePassed ? (
          <Button variant="ghost" className="min-h-10 shrink-0 px-3 text-sm" loading={pending} onClick={skip}>
            {t("sandboxSkip")}
          </Button>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
    </div>
  );
}
