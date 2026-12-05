"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

export function DeleteGroup({ groupId, name }: { groupId: string; name: string }) {
  const t = useTranslations("groupForm");
  const errorText = useErrorText();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (window.prompt(t("deleteConfirm", { name })) !== name) return;
    setPending(true);
    const { error: err } = await createClient().rpc("delete_group", { p_group_id: groupId });
    setPending(false);
    if (err) return setError(errorText(err));
    router.push("/groups");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-2">
      <Button variant="danger" className="self-start" loading={pending} onClick={remove}>{t("delete")}</Button>
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
    </div>
  );
}
