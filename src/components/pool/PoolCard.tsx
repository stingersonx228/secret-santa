"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckIcon } from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/Field";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "../../../supabase/database.types";
import { isOpenStatus, parseAmount, percentOf, type PoolStatus } from "./amount";

type Fns = Database["public"]["Functions"];
export type PoolRow = Fns["get_group_pools"]["Returns"][number];
export type ContributionRow = Fns["get_pool_contributions"]["Returns"][number];

const STATUS_STYLE: Record<PoolStatus, string> = {
  collecting: "bg-amber/15 text-amber",
  collected: "bg-mint/15 text-mint",
  bought: "bg-mint text-amber-ink",
  cancelled: "bg-coral/15 text-coral",
};

export function PoolCard({ pool, contributions }: { pool: PoolRow; contributions: ContributionRow[] }) {
  const t = useTranslations("pool");
  const format = useFormatter();
  const errorText = useErrorText();
  const router = useRouter();
  const [confirm, dialog] = useConfirm();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(pool.my_amount != null ? String(Number(pool.my_amount)) : "");
  const [amountError, setAmountError] = useState<string | undefined>();

  const target = Number(pool.target_amount);
  const pledged = Number(pool.pledged_total);
  const transferred = Number(pool.transferred_total);
  const money = (n: number) =>
    format.number(n, { style: "currency", currency: pool.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const status = pool.status as PoolStatus;
  const open = isOpenStatus(pool.status);
  const mine = pool.my_amount != null ? Number(pool.my_amount) : null;
  const transferredPct = percentOf(transferred, target);
  const pledgedPct = percentOf(pledged, target);

  // Все действия устроены одинаково: RPC, ошибка в карточке или обновление страницы.
  const run = async (key: string, call: () => PromiseLike<{ error: Parameters<typeof errorText>[0] }>) => {
    setPending(key);
    setError(null);
    const { error: err } = await call();
    setPending(null);
    if (err) return setError(errorText(err));
    router.refresh();
  };

  const pledge = (event: FormEvent) => {
    event.preventDefault();
    const n = parseAmount(amount, target);
    if (n === null) {
      // Отдельный текст, когда сумма корректна, но больше цели: так понятнее, что исправить.
      setAmountError(parseAmount(amount) !== null ? t("amountTooBig", { target: money(target) }) : t("amountInvalid"));
      return;
    }
    setAmountError(undefined);
    return run("pledge", () => createClient().rpc("pledge_to_pool", { p_pool_id: pool.pool_id, p_amount: n }));
  };

  const withdraw = async () => {
    const ok = await confirm({ title: t("withdrawConfirm"), text: t("withdrawConfirmText"), confirmLabel: t("withdraw"), danger: true });
    if (!ok) return;
    setAmount("");
    return run("withdraw", () => createClient().rpc("withdraw_contribution", { p_pool_id: pool.pool_id }));
  };

  const setStatus = async (next: PoolStatus) => {
    // «Куплено» и «отменён» окончательны: спрашиваем перед ними.
    if (next === "bought" || next === "cancelled") {
      const ok = await confirm(next === "bought"
        ? { title: t("boughtConfirm"), text: t("boughtConfirmText"), confirmLabel: t("boughtConfirmLabel") }
        : { title: t("cancelConfirm"), text: t("cancelConfirmText"), confirmLabel: t("cancelConfirmLabel"), danger: true });
      if (!ok) return;
    }
    return run(next, () => createClient().rpc("set_pool_status", { p_pool_id: pool.pool_id, p_status: next }));
  };

  return (
    <Card className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 text-xl font-bold break-words text-ink">{pool.title}</h3>
        <span className={cn("rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap", STATUS_STYLE[status])}>
          {t(`status.${status}`)}
        </span>
      </header>

      <div className="-mt-2 flex flex-col gap-1 text-sm text-frost">
        <p className="break-words">{t("forName", { name: pool.recipient_name ?? t("someoneLeft") })}</p>
        <p className="break-words">{t("createdBy", { name: pool.creator_name ?? t("someoneLeft") })}</p>
        {pool.note ? <p className="mt-1 break-words whitespace-pre-line text-snow/90">{pool.note}</p> : null}
      </div>

      <div className="flex flex-col gap-2">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={transferredPct}
          aria-label={t("progressLabel", { percent: transferredPct })}
          className="relative h-3 overflow-hidden rounded-full bg-night-high ring-1 ring-wire"
        >
          <div className="absolute inset-y-0 left-0 rounded-full bg-amber/35 transition-[width] duration-500" style={{ width: `${pledgedPct}%` }} />
          <div className="absolute inset-y-0 left-0 rounded-full bg-mint transition-[width] duration-500" style={{ width: `${transferredPct}%` }} />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1.5 text-snow">
            <span aria-hidden className="size-2.5 rounded-full bg-mint" />
            {t("transferredOf", { transferred: money(transferred), target: money(target) })}
          </span>
          <span className="flex items-center gap-1.5 text-frost">
            <span aria-hidden className="size-2.5 rounded-full bg-amber/60" />
            {t("pledgedTotal", { pledged: money(pledged) })}
          </span>
        </div>
      </div>

      <section className="flex flex-col gap-3 rounded-(--radius-control) bg-night-high/60 p-4 ring-1 ring-wire">
        <h4 className="font-semibold text-snow">{t("myTitle")}</h4>
        {mine != null ? (
          <p className={cn("flex items-center gap-1.5 text-sm", pool.my_transferred_at ? "text-mint" : "text-frost")}>
            {pool.my_transferred_at ? <CheckIcon aria-hidden className="size-4" /> : null}
            {pool.my_transferred_at ? t("youTransferred", { amount: money(mine) }) : t("youPledged", { amount: money(mine) })}
          </p>
        ) : null}
        {open ? (
          <>
            <form onSubmit={pledge} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <Field
                className="min-w-0 flex-1"
                label={t("myAmount", { currency: pool.currency })}
                inputMode="decimal"
                value={amount}
                onChange={(e) => { setAmount(e.target.value); setAmountError(undefined); }}
                error={amountError}
              />
              <Button type="submit" className="sm:mt-7" loading={pending === "pledge"}>{mine != null ? t("update") : t("pledge")}</Button>
            </form>
            {mine != null ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  loading={pending === "transfer"}
                  onClick={() => run("transfer", () => createClient().rpc("set_contribution_transferred", { p_pool_id: pool.pool_id, p_transferred: !pool.my_transferred_at }))}
                >
                  {pool.my_transferred_at ? t("unmarkTransferred") : (<><CheckIcon aria-hidden className="size-5" />{t("markTransferred")}</>)}
                </Button>
                <Button variant="ghost" className="text-coral!" loading={pending === "withdraw"} onClick={withdraw}>{t("withdraw")}</Button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-frost">{t("frozen")}</p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h4 className="font-semibold text-snow">{t("listTitle")}</h4>
        <p className="text-sm text-frost">{t("contributors", { count: contributions.length })}</p>
        {contributions.length > 0 ? (
          <ul className="flex flex-col divide-y divide-wire">
            {contributions.map((c) => (
              <li key={c.member_id} className="flex items-center gap-3 py-2.5">
                <Avatar name={c.display_name} url={c.avatar_url} />
                <span className="min-w-0 flex-1 truncate text-snow">
                  {c.display_name ?? t("someoneLeft")}
                  {c.is_me ? <span className="text-frost"> · {t("you")}</span> : null}
                </span>
                <span className="flex flex-col items-end text-right">
                  <span className="font-semibold whitespace-nowrap text-snow">{money(Number(c.amount))}</span>
                  <span className={cn("text-xs", c.transferred_at ? "text-mint" : "text-frost")}>
                    {c.transferred_at ? t("stateTransferred") : t("statePledged")}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {pool.can_manage && open ? (
        <section className="flex flex-col gap-2 border-t border-wire pt-4">
          <h4 className="font-semibold text-snow">{t("manageTitle")}</h4>
          <div className="flex flex-wrap gap-2">
            {status === "collecting" ? (
              <Button variant="secondary" loading={pending === "collected"} onClick={() => setStatus("collected")}>{t("toCollected")}</Button>
            ) : (
              <Button variant="secondary" loading={pending === "collecting"} onClick={() => setStatus("collecting")}>{t("toCollecting")}</Button>
            )}
            <Button loading={pending === "bought"} onClick={() => setStatus("bought")}>{t("toBought")}</Button>
            <Button variant="ghost" className="text-coral!" loading={pending === "cancelled"} onClick={() => setStatus("cancelled")}>{t("toCancelled")}</Button>
          </div>
        </section>
      ) : null}

      {error ? <p role="alert" className="text-sm text-coral">{error}</p> : null}
      {dialog}
    </Card>
  );
}
