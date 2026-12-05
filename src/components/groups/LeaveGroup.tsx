"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

export function LeaveGroup({ groupId }: { groupId: string }) {
  const t = useTranslations("groups");
  const errorText = useErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    if (!window.confirm(t("confirmLeave"))) return;
    setPending(true);
    const { error: err } = await createClient().rpc("leave_group", { p_group_id: groupId });
    setPending(false);
    if (err) return setError(errorText(err));
    router.push("/groups");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-1">
      <Button variant="ghost" className="self-start text-berry" loading={pending} onClick={leave}>{t("leave")}</Button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
