"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

type Assignment = {
  revealed: boolean;
  receiver_display_name: string | null;
  receiver_avatar_url: string | null;
};

type Reveal = {
  giver_display_name: string | null;
  receiver_display_name: string | null;
};

type Props = {
  groupId: string;
  initialAssignment: Assignment;
  initialReveals: Reveal[];
};

export function RevealPanel({ groupId, initialAssignment, initialReveals }: Props) {
  const t = useTranslations("game");
  const router = useRouter();
  const [assignment, setAssignment] = useState(initialAssignment);
  const [reveals, setReveals] = useState(initialReveals);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (assignment.revealed) return;

    async function poll() {
      const supabase = createClient();
      const [{ data: assignRows }, { data: revealRows }] = await Promise.all([
        supabase.rpc("get_my_assignment", { p_group_id: groupId }),
        supabase.rpc("get_reveals", { p_group_id: groupId }),
      ]);
      const a = assignRows?.[0];
      if (a) setAssignment(a);
      if (revealRows) setReveals(revealRows);
      if (a?.revealed) {
        clearInterval(intervalRef.current!);
        setRevealed(true);
      }
    }

    intervalRef.current = setInterval(poll, 5000);
    return () => clearInterval(intervalRef.current!);
  }, [groupId, assignment.revealed]);

  async function reveal() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("reveal_my_pair", { p_group_id: groupId });
      if (rpcError) {
        if (rpcError.message.includes("REVEAL_NOT_YET")) {
          setError(t("reveal.errorNotYet"));
        } else if (rpcError.message.includes("ALREADY_REVEALED")) {
          router.refresh();
        } else {
          setError(t("reveal.errorGeneric"));
        }
        return;
      }
      setRevealed(true);
      const supabase2 = createClient();
      const [{ data: assignRows }, { data: revealRows }] = await Promise.all([
        supabase2.rpc("get_my_assignment", { p_group_id: groupId }),
        supabase2.rpc("get_reveals", { p_group_id: groupId }),
      ]);
      if (assignRows?.[0]) setAssignment(assignRows[0]);
      if (revealRows) setReveals(revealRows);
    } finally {
      setLoading(false);
    }
  }

  const isRevealed = assignment.revealed || revealed;
  const initials = (assignment.receiver_display_name ?? "?")[0].toUpperCase();

  return (
    <div className="space-y-4">
      {!isRevealed ? (
        <div className="rounded-2xl bg-paper border border-line p-6 text-center space-y-4">
          <div className="text-5xl animate-sway">🎄</div>
          <p className="text-muted text-sm">{t("reveal.hint")}</p>
          <div className="space-y-2">
            <button
              onClick={reveal}
              disabled={loading}
              aria-busy={loading}
              className="w-full rounded-(--radius-control) bg-berry px-5 py-3 font-semibold text-cream disabled:opacity-40 hover:bg-berry-dark transition-colors"
            >
              {loading ? t("reveal.revealing") : t("reveal.cta")}
            </button>
            {error && <p className="text-xs text-berry">{error}</p>}
          </div>
        </div>
      ) : (
        <div className={`rounded-2xl border border-line p-6 space-y-3 ${revealed ? "animate-reveal" : ""}`}>
          <p className="text-xs text-muted uppercase tracking-wide">{t("reveal.yourGiftee")}</p>
          <div className="flex items-center gap-4">
            {assignment.receiver_avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={assignment.receiver_avatar_url}
                alt={assignment.receiver_display_name ?? ""}
                className="size-16 rounded-full object-cover ring-2 ring-berry/30"
              />
            ) : (
              <div className="size-16 rounded-full bg-berry-soft flex items-center justify-center text-2xl font-bold text-berry">
                {initials}
              </div>
            )}
            <div>
              <p className="font-display text-2xl font-bold text-pine">
                {assignment.receiver_display_name}
              </p>
              <p className="text-sm text-muted mt-0.5">{t("reveal.gifteeLabel")}</p>
            </div>
          </div>
        </div>
      )}

      {reveals.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted uppercase tracking-wide">
            {t("reveal.knownPairs")}
          </p>
          {reveals.map((r, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-xl border border-line bg-paper px-4 py-2.5 text-sm"
            >
              <span className="font-semibold flex-1 text-ink">{r.giver_display_name}</span>
              <span className="text-muted text-xs">→</span>
              <span className="flex-1 text-right text-ink">{r.receiver_display_name}</span>
            </div>
          ))}
        </div>
      )}

      <style>{`
        @keyframes sway {
          0%, 100% { transform: rotate(-6deg); }
          50% { transform: rotate(6deg); }
        }
        @keyframes reveal {
          0% { opacity: 0; transform: scale(0.85) translateY(12px); }
          60% { transform: scale(1.04) translateY(-2px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        .animate-sway {
          display: inline-block;
          animation: sway 2.4s ease-in-out infinite;
        }
        .animate-reveal {
          animation: reveal 0.55s cubic-bezier(0.34,1.56,0.64,1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-sway, .animate-reveal { animation: none; }
        }
      `}</style>
    </div>
  );
}
