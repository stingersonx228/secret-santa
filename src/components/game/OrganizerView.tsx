import { getTranslations } from "next-intl/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Card } from "@/components/ui/Card";
import { CheckIcon, LockIcon } from "@/components/icons";
import type { Database } from "../../../supabase/database.types";

const TEST_URL = "https://github.com/stingersonx228/secret-santa/blob/main/supabase/tests/differential.mjs";

/** uuid в коротком виде: сырой ответ остаётся честным, но читается. */
const short = (value: unknown) => JSON.stringify(value, null, 2).replace(/"([0-9a-f]{8})-[0-9a-f-]{27}"/g, '"$1…"');

/**
 * «Что видит организатор»: те же запросы, что мог бы сделать любопытный организатор из DevTools, выполненные
 * прямо сейчас с его токеном. Ответы показываем как есть. Если бы RLS пропускала лишнее, это было бы видно здесь.
 */
export async function OrganizerView({ supabase, groupId, total }: { supabase: SupabaseClient<Database>; groupId: string; total: number }) {
  const t = await getTranslations("game");

  const [{ data: pairs }, { data: myAssignment }, { data: santaChat }, { data: members }] = await Promise.all([
    supabase.from("assignments").select("giver_member_id, receiver_member_id, chat_id").eq("group_id", groupId),
    supabase.rpc("get_my_assignment", { p_group_id: groupId }),
    supabase.rpc("get_santa_chat", { p_group_id: groupId }),
    supabase.rpc("get_group_members", { p_group_id: groupId }),
  ]);
  const ownChats = new Set([myAssignment?.[0]?.chat_id, santaChat?.[0]?.chat_id].filter(Boolean));
  const myMember = members?.find((m) => m.is_me)?.member_id;
  const myReceiver = myAssignment?.[0]?.receiver_member_id;
  const memberIds = (members ?? []).map((m) => m.member_id);

  // Сообщения в базе общие для всех групп пользователя: свои чаты собираем по всем группам с жеребьёвкой,
  // иначе собственная переписка в другой группе выглядела бы как чужая.
  const { data: myGroups } = await supabase.rpc("get_my_groups");
  const drawnIds = (myGroups ?? []).filter((g) => g.status === "drawn").map((g) => g.group_id);
  const sides = await Promise.all(drawnIds.flatMap((id) => [
    supabase.rpc("get_my_assignment", { p_group_id: id }).then((r) => r.data?.[0]?.chat_id),
    supabase.rpc("get_santa_chat", { p_group_id: id }).then((r) => r.data?.[0]?.chat_id),
  ]));
  const allOwnChats = new Set(sides.filter(Boolean));

  const [{ data: messages }, { data: wishlist }, { data: progress }] = await Promise.all([
    supabase.from("messages").select("chat_id"),
    memberIds.length ? supabase.from("wishlist_items").select("member_id").in("member_id", memberIds) : Promise.resolve({ data: [] }),
    supabase.rpc("get_group_progress", { p_group_id: groupId }),
  ]);

  const foreignPairs = (pairs ?? []).filter((p) => !ownChats.has(p.chat_id)).length;
  const foreignMessages = (messages ?? []).filter((m) => !allOwnChats.has(m.chat_id)).length;
  const foreignWishlists = new Set((wishlist ?? []).map((w) => w.member_id).filter((id) => id !== myMember && id !== myReceiver)).size;

  const checks = [
    { label: t("orgView.pairs", { total }), value: `${t("orgView.rows", { count: pairs?.length ?? 0 })} · ${t("orgView.foreign", { count: foreignPairs })}`, ok: foreignPairs === 0 },
    { label: t("orgView.messages"), value: t("orgView.foreign", { count: foreignMessages }), ok: foreignMessages === 0 },
    { label: t("orgView.wishlists"), value: t("orgView.foreign", { count: foreignWishlists }), ok: foreignWishlists === 0 },
    { label: t("orgView.progress"), value: t("orgView.numbersOnly"), ok: true },
  ];

  return (
    <section aria-labelledby="org-view-title">
    <Card className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <LockIcon aria-hidden className="size-5 text-amber" />
        <h2 id="org-view-title" className="text-xl font-bold text-ink">{t("orgView.title")}</h2>
      </div>
      <p className="text-sm text-muted">{t("orgView.lead")}</p>
      <ul className="flex flex-col divide-y divide-line">
        {checks.map((c) => (
          <li key={c.label} className="flex items-start gap-3 py-2.5">
            <CheckIcon aria-hidden className={c.ok ? "mt-0.5 size-5 shrink-0 text-mint" : "mt-0.5 size-5 shrink-0 text-coral"} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-snow">{c.label}</p>
              <p className="text-sm font-semibold text-frost">{c.value}</p>
            </div>
          </li>
        ))}
      </ul>
      {/* Отступы на summary, а не на details: кликабельна вся плашка, а не строка текста высотой 20 px. */}
      <details className="rounded-xl bg-night-high/60 ring-1 ring-wire">
        <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold text-snow">{t("orgView.raw")}</summary>
        <div className="flex flex-col gap-3 px-4 pb-3 text-xs">
          <div>
            <p className="mb-1 font-mono text-frost">select * from assignments where group_id = …</p>
            <pre className="overflow-x-auto rounded-lg bg-night p-3 text-snow">{short(pairs ?? [])}</pre>
          </div>
          <div>
            <p className="mb-1 font-mono text-frost">rpc get_group_progress</p>
            <pre className="overflow-x-auto rounded-lg bg-night p-3 text-snow">{short(progress ?? [])}</pre>
          </div>
        </div>
      </details>
      <p className="text-sm text-muted">
        {t("orgView.proof")}{" "}
        <a href={TEST_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-pine underline">
          {t("orgView.proofLink")} ↗
        </a>
      </p>
    </Card>
    </section>
  );
}
