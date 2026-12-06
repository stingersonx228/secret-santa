"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Field } from "@/components/ui/Field";
import { cn } from "@/components/ui/cn";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Invite = { invite_id: string; email: string; name: string; status: string };

const PREVIEW = 20;

/** Приглашённые по списку: статус «ждёт / вступил», персональный текст со ссылкой, удаление. */
export function InviteList({ invites, groupName, code, open }: { invites: Invite[]; groupName: string; code: string; open: boolean }) {
  const t = useTranslations("invites");
  const errorText = useErrorText();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const joined = invites.filter((i) => i.status === "joined").length;
  const big = invites.length > PREVIEW;
  const q = query.trim().toLocaleLowerCase();
  const found = q ? invites.filter((i) => i.email.includes(q) || i.name.toLocaleLowerCase().includes(q)) : invites;
  const shown = q || expanded ? found : found.slice(0, PREVIEW);

  const copy = async (invite: Invite) => {
    const greeting = invite.name ? t("greetingName", { name: invite.name }) : t("greeting");
    const text = t("personalText", { greeting, group: groupName, link: `${window.location.origin}/join/${code}` });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(invite.invite_id);
      setTimeout(() => setCopied((c) => (c === invite.invite_id ? null : c)), 2000);
    } catch {
      // Буфер обмена недоступен (старый браузер, нет разрешения): ссылка всё равно есть на странице группы.
    }
  };

  const remove = async (invite: Invite) => {
    const ok = await confirm({ title: t("confirmRemove", { email: invite.email }), confirmLabel: t("remove"), danger: true });
    if (!ok) return;
    setPending(invite.invite_id);
    setError(null);
    const { error: err } = await createClient().rpc("remove_group_invite", { p_invite_id: invite.invite_id });
    setPending(null);
    if (err) return setError(errorText(err));
    router.refresh();
  };

  if (invites.length === 0) return <p className="text-muted">{t("listEmpty")}</p>;

  return (
    <div className="flex flex-col gap-3">
      {confirmDialog}
      <p className="text-sm text-muted">{t("statusSummary", { joined, total: invites.length })}</p>
      {big ? <Field label={t("search")} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" /> : null}
      {q && found.length === 0 ? <p className="text-muted">{t("noMatch", { query: query.trim() })}</p> : null}
      {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
      <ul className="flex flex-col divide-y divide-line">
        {shown.map((i) => (
          <li key={i.invite_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold break-words text-ink">{i.name || i.email}</p>
              {i.name ? <p className="text-sm break-all text-muted">{i.email}</p> : null}
            </div>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", i.status === "joined" ? "bg-mint/15 text-mint" : "bg-night-high text-frost")}>
              {i.status === "joined" ? t("statusJoined") : t("statusPending")}
            </span>
            {i.status === "pending" ? (
              <div className="flex w-full justify-end gap-1 sm:w-auto">
                {/* После жеребьёвки ссылка уже не впустит: копировать нечего. */}
                {open ? (
                  <Button variant="ghost" className="min-h-10 px-3 text-sm whitespace-nowrap" onClick={() => copy(i)}>
                    {copied === i.invite_id ? t("copied") : t("copy")}
                  </Button>
                ) : null}
                <Button variant="ghost" className="min-h-10 px-3 text-sm text-berry" loading={pending === i.invite_id} aria-label={`${t("remove")}: ${i.name || i.email}`} onClick={() => remove(i)}>
                  {t("remove")}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">{copied ? t("copied") : ""}</p>
      {big && !q ? (
        <Button variant="secondary" className="self-start" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? t("showLess") : t("showAll", { count: invites.length })}
        </Button>
      ) : null}
    </div>
  );
}
