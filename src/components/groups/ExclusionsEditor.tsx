"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Member = { member_id: string; display_name: string | null };

export function ExclusionsEditor({ groupId, members, sets }: { groupId: string; members: Member[]; sets: Array<{ set_id: string; member_ids: string[] }> }) {
  const t = useTranslations("exclusions");
  const errorText = useErrorText();
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = (id: string) => members.find((m) => m.member_id === id)?.display_name ?? "?";
  // Имена в наборе в порядке списка участников, а не в порядке внутренних id.
  const order = (id: string) => members.findIndex((m) => m.member_id === id);

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const add = async () => {
    if (selected.length < 2) return setError(t("pickTwo"));
    setPending("add");
    setError(null);
    const { error: err } = await createClient().rpc("add_exclusion", { p_group_id: groupId, p_member_ids: selected });
    setPending(null);
    if (err) return setError(errorText(err));
    setSelected([]);
    router.refresh();
  };

  const remove = async (setId: string) => {
    setPending(setId);
    setError(null);
    const { error: err } = await createClient().rpc("remove_exclusion", { p_set_id: setId });
    setPending(null);
    if (err) return setError(errorText(err));
    router.refresh();
  };

  return (
    <>
      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">{t("current")}</h2>
        {sets.length === 0 ? <p className="text-muted">{t("none")}</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {sets.map((s) => (
              <li key={s.set_id} className="flex items-center justify-between gap-3 py-3">
                <p className="text-ink">{[...s.member_ids].sort((a, b) => order(a) - order(b)).map(name).join(" · ")}</p>
                <Button variant="ghost" className="min-h-10 px-3 text-sm text-berry" loading={pending === s.set_id} aria-label={`${t("remove")}: ${[...s.member_ids].sort((a, b) => order(a) - order(b)).map(name).join(", ")}`} onClick={() => remove(s.set_id)}>{t("remove")}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="text-xl font-bold text-ink">{t("addTitle")}</h2>
        <p className="text-muted">{t("addText")}</p>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">{t("addTitle")}</legend>
          {members.map((m) => (
            <label key={m.member_id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-(--radius-control) px-3 ring-1 ring-line hover:bg-pine-soft has-checked:bg-pine-soft has-checked:ring-pine">
              <input type="checkbox" className="size-5 accent-pine" checked={selected.includes(m.member_id)} onChange={() => toggle(m.member_id)} />
              <span className="text-ink">{m.display_name}</span>
            </label>
          ))}
        </fieldset>
        {error ? <p role="alert" className="text-sm text-berry">{error}</p> : null}
        <Button className="self-start" loading={pending === "add"} onClick={add}>{t("add")}</Button>
      </Card>
    </>
  );
}
