"use client";

import { useEffect, useState } from "react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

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
  myMemberId: string | null;
  initialAssignment: Assignment | null;
  initialReveals: Reveal[];
};

const POLL_MS = 5000;

export function RevealPanel({ groupId, exchangeAt, myMemberId, initialAssignment, initialReveals }: Props) {
  const t = useTranslations("game");
  const errorText = useErrorText();
  const format = useFormatter();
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
    if (loading || !window.confirm(t("reveal.confirm"))) return;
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
      {assignment && !assignment.revealed ? (
        <div className="flex flex-col items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 text-center ring-1 ring-wire">
          <div aria-hidden className="reveal-sway text-5xl">🎄</div>
          <p className="text-muted">{t("reveal.hint")}</p>
          {open ? (
            <Button variant="danger" size="lg" className="w-full" loading={loading} onClick={reveal}>
              {t("reveal.cta")}
            </Button>
          ) : (
            <p className="rounded-xl bg-gold-soft px-4 py-3 text-sm text-gold-text">
              {t("reveal.notYet", { date: format.dateTime(new Date(exchangeAt), { dateStyle: "long", timeStyle: "short" }) })}
            </p>
          )}
          {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
        </div>
      ) : null}

      {assignment?.revealed ? (
        <div className={`flex items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 ring-1 ring-wire ${justRevealed ? "reveal-pop" : ""}`}>
          <Avatar name={assignment.receiver_display_name} url={assignment.receiver_avatar_url} size="lg" />
          <div>
            <p className="text-sm text-muted">{t("reveal.yourGiftee")}</p>
            <p className="font-display text-2xl font-bold text-ink">{assignment.receiver_display_name}</p>
          </div>
        </div>
      ) : null}

      <div className="flex items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 ring-1 ring-wire">
        {mySanta ? (
          <>
            <Avatar name={mySanta.giver_display_name} url={mySanta.giver_avatar_url} size="lg" />
            <div>
              <p className="text-sm text-muted">{t("reveal.yourSanta")}</p>
              <p className="font-display text-2xl font-bold text-ink">{mySanta.giver_display_name ?? "?"}</p>
            </div>
          </>
        ) : (
          <>
            <span aria-hidden className="grid size-16 place-items-center rounded-full bg-berry-soft text-3xl">🎅</span>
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
              <span aria-hidden className="text-muted">🎁→</span>
              <span className="flex-1 truncate text-right text-ink">{r.receiver_display_name ?? "?"}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
