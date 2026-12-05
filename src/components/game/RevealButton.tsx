"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

export function RevealButton({ groupId }: { groupId: string }) {
  const t = useTranslations("game");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reveal() {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("reveal_my_pair", { p_group_id: groupId });
      if (rpcError) {
        if (rpcError.message.includes("REVEAL_NOT_YET")) {
          setError(t("reveal.errorNotYet"));
        } else {
          setError(t("reveal.errorGeneric"));
        }
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        onClick={reveal}
        disabled={loading}
        className="w-full rounded-(--radius-control) bg-berry px-5 py-3 font-semibold text-cream disabled:opacity-40 hover:bg-berry-dark transition-colors"
      >
        {loading ? t("reveal.revealing") : t("reveal.cta")}
      </button>
      {error && <p className="text-xs text-berry text-center">{error}</p>}
    </div>
  );
}
