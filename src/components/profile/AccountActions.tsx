"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

export function AccountActions({ userId, groupNames }: { userId: string; groupNames: Record<string, string> }) {
  const t = useTranslations("profile");
  const errorText = useErrorText();
  const router = useRouter();
  const [pending, setPending] = useState<"logout" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ownedGroups, setOwnedGroups] = useState<string[]>([]);

  const logout = async () => {
    setPending("logout");
    await createClient().auth.signOut();
    router.replace("/");
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(t("deleteConfirm"))) return;
    setPending("delete");
    setError(null);
    setOwnedGroups([]);
    const supabase = createClient();
    const { data, error: err } = await supabase.rpc("delete_my_account");
    void data;
    if (err) {
      setPending(null);
      if (errorCode(err) === "OWNER_MUST_TRANSFER") {
        try { setOwnedGroups(JSON.parse(err.details ?? "[]")); } catch { setOwnedGroups([]); }
      }
      return setError(errorText(err));
    }
    // Аккаунта уже нет; файлы аватара удаляем по возможности (контракт 1.10), потом выходим.
    const { data: files } = await supabase.storage.from("avatars").list(userId);
    if (files?.length) await supabase.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <Button variant="secondary" className="self-start" loading={pending === "logout"} onClick={logout}>{t("logout")}</Button>
      <div className="flex flex-col gap-2 border-t border-line pt-4">
        <h2 className="text-xl font-bold text-berry">{t("deleteTitle")}</h2>
        <p className="text-muted">{t("deleteText")}</p>
        <Button variant="danger" className="self-start" loading={pending === "delete"} onClick={remove}>{t("delete")}</Button>
        {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
        {ownedGroups.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {ownedGroups.map((id) => (
              <li key={id}><Link href={`/groups/${id}/settings`} className="font-semibold text-pine underline">{groupNames[id] ?? id}</Link></li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
