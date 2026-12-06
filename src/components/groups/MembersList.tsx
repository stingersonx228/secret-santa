"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { MemberActions } from "@/components/groups/MemberActions";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";

type Member = {
  member_id: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
  status: string;
  wishlist_filled: boolean;
  is_me: boolean;
};

// Больше 20 строк на телефоне — это уже прокрутка на несколько экранов: дальше поиск и «Показать всех».
const PREVIEW = 20;

/** Список участников группы. В больших (корпоративных) группах есть поиск по имени и сворачивание. */
export function MembersList({ groupId, members, organizer, open, labelledBy }: {
  groupId: string;
  members: Member[];
  organizer: boolean;
  open: boolean;
  labelledBy: string;
}) {
  const t = useTranslations("groups");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const big = members.length > PREVIEW;
  const name = (m: Member) => (m.status === "left" ? t("leftMember") : m.display_name ?? "");
  const q = query.trim().toLocaleLowerCase();
  const found = q ? members.filter((m) => name(m).toLocaleLowerCase().includes(q)) : members;
  const shown = q || expanded ? found : found.slice(0, PREVIEW);

  return (
    <>
      {big ? (
        <div className="flex flex-col gap-1">
          <Field label={t("membersSearch")} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          <p role="status" className="sr-only">{q ? t("membersFound", { count: found.length }) : ""}</p>
        </div>
      ) : null}
      {q && found.length === 0 ? <p className="text-muted">{t("membersNoMatch", { query: query.trim() })}</p> : null}
      <ul aria-labelledby={labelledBy} className="flex flex-col divide-y divide-line">
        {shown.map((m) => (
          <li key={m.member_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="shrink-0"><Avatar name={m.display_name} url={m.avatar_url} /></span>
              <div className="min-w-0">
                <p className="font-semibold break-words text-ink">
                  {name(m)}
                  {m.is_me ? <span className="ml-1 text-sm font-normal text-muted">({t("you")})</span> : null}
                </p>
                <p className="text-sm text-muted">
                  {m.role === "organizer" ? t("roleOrganizer") : t("roleParticipant")}
                  {m.status === "active" ? ` · ${m.wishlist_filled ? t("wishlistReady") : t("wishlistEmpty")}` : ""}
                </p>
              </div>
            </div>
            {organizer && !m.is_me && m.status === "active" ? (
              <MemberActions groupId={groupId} memberId={m.member_id} name={m.display_name ?? ""} canRemove={open} />
            ) : null}
          </li>
        ))}
      </ul>
      {big && !q ? (
        <Button variant="secondary" className="self-start" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? t("membersShowLess") : t("membersShowAll", { count: members.length })}
        </Button>
      ) : null}
    </>
  );
}
