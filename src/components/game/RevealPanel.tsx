"use client";

import { useEffect, useState } from "react";
import { useNow, useTranslations } from "next-intl";
import { Garland, type Bulb } from "@/components/garland/Garland";
import { ArrowRightIcon, GiftIcon, SantaHatIcon } from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";

type Assignment = { revealed: boolean; receiver_display_name: string | null; receiver_avatar_url: string | null };
type Reveal = {
  giver_member_id: string | null;
  giver_display_name: string | null;
  giver_avatar_url: string | null;
  receiver_member_id: string | null;
  receiver_display_name: string | null;
  receiver_avatar_url: string | null;
};

type Props = {
  groupId: string;
  exchangeAt: string;
  /** Дата вручения, отформатированная на сервере: ICU в Node и в браузере пишут казахскую дату по-разному. */
  exchangeAtLabel: string;
  myMemberId: string | null;
  initialAssignment: Assignment | null;
  initialReveals: Reveal[];
};

const POLL_MS = 5000;
// Праздничная гирлянда финала: чисто декоративная, все лампочки загораются волной.
const FINALE: Bulb[] = Array.from({ length: 7 }, (_, i) => ({ id: `finale-${i}`, label: "", state: "on" }));

export function RevealPanel({ groupId, exchangeAt, exchangeAtLabel, myMemberId, initialAssignment, initialReveals }: Props) {
  const t = useTranslations("game");
  const errorText = useErrorText();
  const [confirm, confirmDialog] = useConfirm();
  const now = useNow({ updateInterval: 30_000 });
  const [assignment, setAssignment] = useState(initialAssignment);
  const [reveals, setReveals] = useState(initialReveals);
  const [justRevealed, setJustRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = now.getTime() >= new Date(exchangeAt).getTime();

  // Пары в Realtime намеренно не публикуются (контракт 3.8): опрашиваем раз в 5 секунд, пока вкладка видна.
  useEffect(() => {
    const supabase = createClient();
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.rpc("get_reveals", { p_group_id: groupId });
      if (data) setReveals(data);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [groupId]);

  async function reveal() {
    if (loading || !(await confirm({ title: t("reveal.confirm"), confirmLabel: t("reveal.cta") }))) return;
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc("reveal_my_pair", { p_group_id: groupId });
    if (rpcError && errorCode(rpcError) !== "ALREADY_REVEALED") {
      setLoading(false);
      setError(errorText(rpcError));
      return;
    }
    const { data } = await supabase.rpc("get_reveals", { p_group_id: groupId });
    if (data) setReveals(data);
    setAssignment((a) => (a ? { ...a, revealed: true } : a));
    setJustRevealed(true);
    setLoading(false);
  }

  const mySanta = myMemberId ? reveals.find((r) => r.receiver_member_id === myMemberId) : undefined;

  return (
    <div className="flex flex-col gap-4">
      {confirmDialog}
      {assignment && !assignment.revealed ? (
        <div className="flex flex-col items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 text-center ring-1 ring-wire">
          <span aria-hidden className="reveal-sway grid size-20 place-items-center rounded-full bg-amber/15 text-amber shadow-[0_0_48px_-8px_var(--color-amber)]">
            <GiftIcon className="size-10" />
          </span>
          <p className="text-muted">{t("reveal.hint")}</p>
          {open ? (
            <Button variant="danger" size="lg" className="w-full" loading={loading} onClick={reveal}>
              {t("reveal.cta")}
            </Button>
          ) : (
            <p className="rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-text">
              {t("reveal.notYet", { date: exchangeAtLabel })}
            </p>
          )}
          {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
        </div>
      ) : null}

      {assignment?.revealed ? (
        <div className={`flex flex-col gap-4 overflow-hidden rounded-(--radius-card) bg-night-raised px-6 pt-3 pb-6 ring-1 ring-amber/40 ${justRevealed ? "reveal-pop" : ""}`}>
          {/* key перезапускает волну в момент раскрытия, а не только при открытии страницы. */}
          <div aria-hidden key={justRevealed ? "now" : "before"} className="-mx-2">
            <Garland bulbs={FINALE} label="" finale className="mx-auto max-w-md" />
          </div>
          <div className="flex items-center gap-4">
            <Avatar name={assignment.receiver_display_name} url={assignment.receiver_avatar_url} size="lg" />
            <div className="min-w-0">
              <p className="text-sm text-muted">{t("reveal.yourGiftee")}</p>
              <p className="font-display text-3xl font-bold break-words text-amber">{assignment.receiver_display_name}</p>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 ring-1 ring-wire">
        {mySanta ? (
          <>
            <Avatar name={mySanta.giver_display_name} url={mySanta.giver_avatar_url} size="lg" />
            <div className="min-w-0">
              <p className="text-sm text-muted">{t("reveal.yourSanta")}</p>
              <p className="font-display text-2xl font-bold break-words text-ink">{mySanta.giver_display_name ?? "?"}</p>
            </div>
          </>
        ) : (
          <>
            <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-coral/15 text-coral">
              <SantaHatIcon className="size-8" />
            </span>
            <p className="text-muted">{t("reveal.yourSantaHidden")}</p>
          </>
        )}
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="reveal-pairs">
        <h3 id="reveal-pairs" className="text-sm font-semibold text-muted">{t("reveal.knownPairs")}</h3>
        {reveals.length === 0 ? <p className="text-muted">{t("reveal.nobodyYet")}</p> : null}
        <ul className="flex flex-col gap-2">
          {reveals.map((r) => (
            <li
              key={`${r.giver_member_id}-${r.receiver_member_id}`}
              className="reveal-pop flex items-center gap-2 rounded-xl bg-night-raised px-4 py-2.5 text-sm ring-1 ring-wire"
            >
              <span className="flex-1 truncate font-semibold text-ink">{r.giver_display_name ?? "?"}</span>
              <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-amber" />
              <span className="sr-only">{t("reveal.gives")}</span>
              <span className="flex-1 truncate text-right text-ink">{r.receiver_display_name ?? "?"}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
