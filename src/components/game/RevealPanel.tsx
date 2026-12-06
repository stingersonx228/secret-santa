"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useNow, useTranslations } from "next-intl";
import { Garland, type Bulb } from "@/components/garland/Garland";
import { ArrowRightIcon, SantaHatIcon } from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { useErrorText } from "@/components/useErrorText";
import { errorCode } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { CEREMONY, CeremonyEffects, GiftBox, LetterReveal } from "./RevealCeremony";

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
const ease = [0.22, 1, 0.36, 1] as const;
const pairKey = (r: Reveal) => `${r.giver_member_id}-${r.receiver_member_id}`;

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
  const reduce = useReducedMotion();
  // Пары, что были на странице при открытии, только чуть приподнимаются; новые появляются целиком.
  const [initialKeys] = useState(() => new Set(initialReveals.map(pairKey)));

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
      <AnimatePresence mode="wait" initial={false}>
        {assignment && !assignment.revealed ? (
          <motion.div
            key="sealed"
            className="flex flex-col items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 text-center ring-1 ring-wire"
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.2, ease }}
          >
            <span aria-hidden className="relative grid size-28 place-items-center">
              <span className="absolute inset-2 rounded-full bg-amber/15 shadow-[0_0_56px_-6px_var(--color-amber)]" />
              <GiftBox className="reveal-sway" />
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
          </motion.div>
        ) : assignment?.revealed ? (
          <RevealedCard
            key="revealed"
            name={assignment.receiver_display_name}
            avatarUrl={assignment.receiver_avatar_url}
            label={t("reveal.yourGiftee")}
            justRevealed={justRevealed}
            ceremony={justRevealed && !reduce}
          />
        ) : null}
      </AnimatePresence>

      <div className="[perspective:900px]">
        <AnimatePresence mode="wait" initial={false}>
          {mySanta ? (
            <motion.div
              key="santa"
              className="flex origin-top items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 ring-1 ring-amber/30 [backface-visibility:hidden]"
              initial={{ rotateX: -90, opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              transition={{ type: "spring", bounce: 0.3, visualDuration: 0.6, delay: justRevealed ? CEREMONY.after : 0, opacity: { duration: 0.25, delay: justRevealed ? CEREMONY.after : 0 } }}
            >
              <Avatar name={mySanta.giver_display_name} url={mySanta.giver_avatar_url} size="lg" />
              <div className="min-w-0">
                <p className="text-sm text-muted">{t("reveal.yourSanta")}</p>
                <p className="font-display text-2xl font-bold break-words text-ink">{mySanta.giver_display_name ?? "?"}</p>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="hidden"
              className="flex items-center gap-4 rounded-(--radius-card) bg-night-raised p-6 ring-1 ring-wire"
              exit={{ rotateX: 90, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeIn" }}
            >
              <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-full bg-coral/15 text-coral">
                <SantaHatIcon className="size-8" />
              </span>
              <p className="text-muted">{t("reveal.yourSantaHidden")}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="reveal-pairs">
        <h3 id="reveal-pairs" className="text-sm font-semibold text-muted">{t("reveal.knownPairs")}</h3>
        {reveals.length === 0 ? <p className="text-muted">{t("reveal.nobodyYet")}</p> : null}
        <ul className="flex flex-col gap-2">
          {reveals.map((r, i) => {
            const key = pairKey(r);
            const seen = initialKeys.has(key);
            return (
              <motion.li
                key={key}
                layout
                className="flex items-center gap-2 rounded-xl bg-night-raised px-4 py-2.5 text-sm ring-1 ring-wire"
                initial={seen ? { y: 10, scale: 0.98 } : { opacity: 0, y: -10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  type: "spring",
                  bounce: 0.2,
                  visualDuration: 0.45,
                  delay: seen ? Math.min(i, 10) * 0.05 : justRevealed ? CEREMONY.after - 0.3 : 0,
                  layout: { type: "spring", bounce: 0, visualDuration: 0.35 },
                }}
              >
                <span className="flex-1 truncate font-semibold text-ink">{r.giver_display_name ?? "?"}</span>
                <ArrowRightIcon aria-hidden className="size-4 shrink-0 text-amber" />
                <span className="sr-only">{t("reveal.gives")}</span>
                <span className="flex-1 truncate text-right text-ink">{r.receiver_display_name ?? "?"}</span>
              </motion.li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/**
 * Карточка «Вы дарите». В момент раскрытия (ceremony): коробка вздрагивает, крышка слетает, из коробки бьёт тёплый свет
 * и снег, на месте коробки проявляется аватар, имя собирается по буквам, гирлянда загорается волной.
 * При повторном визите карточка сразу статична и читается без ожидания.
 */
function RevealedCard({
  name,
  avatarUrl,
  label,
  justRevealed,
  ceremony,
}: {
  name: string | null;
  avatarUrl: string | null;
  label: string;
  justRevealed: boolean;
  ceremony: boolean;
}) {
  const garlandStyle = { "--finale-delay": ceremony ? `${CEREMONY.garland * 1000}ms` : "0ms" } as CSSProperties;
  return (
    <motion.div
      className="relative flex flex-col items-center gap-1 overflow-hidden rounded-(--radius-card) bg-night-raised px-6 pt-3 pb-7 text-center ring-1 ring-amber/40 shadow-[0_0_60px_-30px_var(--color-amber)]"
      initial={justRevealed ? { opacity: 0, scale: 0.96, y: 14 } : false}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0.25, visualDuration: 0.45 }}
    >
      {/* key перезапускает волну в момент раскрытия, а не только при открытии страницы. */}
      <div aria-hidden key={justRevealed ? "now" : "before"} className="-mx-2 w-full" style={garlandStyle}>
        <Garland bulbs={FINALE} label="" finale className="mx-auto max-w-md" />
      </div>
      <div className="relative grid size-28 place-items-center">
        {ceremony ? <CeremonyEffects /> : null}
        <motion.div
          className="relative"
          initial={ceremony ? { scale: 0.3, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", bounce: 0.45, visualDuration: 0.5, delay: CEREMONY.giftee, opacity: { duration: 0.2, delay: CEREMONY.giftee } }}
        >
          <span aria-hidden className="absolute -inset-3 rounded-full bg-amber/20 blur-md" />
          <Avatar name={name} url={avatarUrl} size="lg" />
        </motion.div>
        {ceremony ? (
          <span className="absolute inset-0 grid place-items-center">
            <GiftBox opening />
          </span>
        ) : null}
      </div>
      <motion.p
        className="text-sm text-muted"
        initial={justRevealed ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: ceremony ? CEREMONY.giftee : 0.15, duration: 0.35 }}
      >
        {label}
      </motion.p>
      <p className="font-display text-3xl font-bold break-words text-amber sm:text-4xl">
        <LetterReveal text={name ?? ""} delay={ceremony ? CEREMONY.name : 0.15} animate={justRevealed} />
      </p>
    </motion.div>
  );
}
