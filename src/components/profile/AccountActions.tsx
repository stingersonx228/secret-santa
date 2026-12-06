"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

type Props = {
  userId: string;
  groupNames: Record<string, string>;
  /** Группы, где я организатор: удаление невозможно, пока роль не передана или группа не удалена. */
  ownedGroupIds: string[];
  /** Демо-аккаунт удалить нельзя, его аватар трогать не надо. */
  isDemo: boolean;
};

export function AccountActions({ userId, groupNames, ownedGroupIds, isDemo }: Props) {
  const t = useTranslations("profile");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const [pending, setPending] = useState<"logout" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ownedGroups, setOwnedGroups] = useState<string[]>([]);

  const logout = async () => {
    setPending("logout");
    // Только это устройство: по умолчанию signOut отзывает все сессии, и выход под общим демо-героем
    // выбил бы его у всех, кто сейчас в нём играет.
    await createClient().auth.signOut({ scope: "local" });
    router.replace("/");
    router.refresh();
  };

  const remove = async () => {
    setError(null);
    setOwnedGroups([]);
    // Сначала то, что сервер всё равно отклонит, чтобы не удалить фото у аккаунта, который останется.
    if (ownedGroupIds.length > 0) {
      setOwnedGroups(ownedGroupIds);
      return setError(errorText({ message: "OWNER_MUST_TRANSFER" }));
    }
    if (isDemo) return setError(errorText({ message: "DEMO_ACCOUNT" }));
    if (!(await confirm({ title: t("deleteConfirm"), confirmLabel: t("delete"), danger: true }))) return;
    setPending("delete");
    const supabase = createClient();
    // Контракт 1.10: файлы аватара клиент удаляет сам и до delete_my_account (после него прав на папку может не быть).
    const { data: files } = await supabase.storage.from("avatars").list(userId);
    if (files?.length) {
      await supabase.storage.from("avatars").remove(files.map((f) => `${userId}/${f.name}`));
      await supabase.from("profiles").update({ avatar_url: null }).eq("id", userId);
    }
    // Картинки вишлистов тоже в своей папке: удаляем до аккаунта по той же причине.
    const { data: images } = await supabase.storage.from("wishlist").list(userId, { limit: 1000 });
    if (images?.length) await supabase.storage.from("wishlist").remove(images.map((f) => `${userId}/${f.name}`));
    const { data: thanksFiles } = await supabase.storage.from("thanks").list(userId, { limit: 1000 });
    if (thanksFiles?.length) await supabase.storage.from("thanks").remove(thanksFiles.map((f) => `${userId}/${f.name}`));
    const { error: err } = await supabase.rpc("delete_my_account");
    if (err) {
      setPending(null);
      if (errorCode(err) === "OWNER_MUST_TRANSFER") {
        try { setOwnedGroups(JSON.parse(err.details ?? "[]")); } catch { setOwnedGroups([]); }
      }
      router.refresh();
      return setError(errorText(err));
    }
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      {confirmDialog}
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
