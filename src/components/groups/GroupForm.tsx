"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

const CURRENCIES = ["KZT", "RUB", "USD", "EUR"] as const;

type Initial = {
  id: string; name: string; budget_amount: number; budget_currency: string; draw_at: string; exchange_at: string; status: string;
  hide_recipient: boolean;
};

/** ISO → значение для input[type=datetime-local] в часовом поясе браузера. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function GroupForm({ initial }: { initial?: Initial }) {
  const t = useTranslations("groupForm");
  const errorText = useErrorText();
  const router = useRouter();
  const locked = initial?.status === "drawn";
  const [values, setValues] = useState({
    name: initial?.name ?? "",
    budget: initial ? String(initial.budget_amount) : "",
    currency: initial?.budget_currency ?? "KZT",
    drawAt: initial ? toLocalInput(initial.draw_at) : "",
    exchangeAt: initial ? toLocalInput(initial.exchange_at) : "",
  });
  const [hideRecipient, setHideRecipient] = useState(initial?.hide_recipient ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  // Схема строится при отправке: проверка «не в прошлом» сравнивает с текущим моментом.
  const date = z.string().min(1, t("dateRequired")).transform((s) => new Date(s))
    .refine((d) => !Number.isNaN(d.getTime()), t("dateRequired"));
  const makeSchema = (now: number) => z
    .object({
      name: z.string().trim().min(1, t("nameInvalid")).max(80, t("nameInvalid")),
      // «1 500,50» и «1500.5» принимаем, «1e3» нет: только цифры, пробелы и один разделитель дробной части.
      budget: z
        .string()
        .transform((v) => v.replace(/[\s\u00a0]/g, "").replace(",", "."))
        .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), t("budgetInvalid"))
        .transform(Number)
        .refine((v) => v > 0 && v <= 9_999_999_999, t("budgetInvalid")),
      currency: z.enum(CURRENCIES),
      drawAt: date,
      exchangeAt: date,
    })
    // zod запускает эти проверки, даже если поле выше не прошло, поэтому сначала убеждаемся, что дата есть.
    .refine((v) => locked || !(v.drawAt instanceof Date) || v.drawAt.getTime() > now, { path: ["drawAt"], message: t("drawInPast") })
    .refine((v) => !(v.drawAt instanceof Date) || !(v.exchangeAt instanceof Date) || v.exchangeAt.getTime() > v.drawAt.getTime(),
      { path: ["exchangeAt"], message: t("exchangeBeforeDraw") });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = makeSchema(Date.now()).safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    setFormError(null);
    setPending(true);
    const v = parsed.data;
    const supabase = createClient();
    if (initial) {
      const { error } = await supabase.rpc("update_group", {
        p_group_id: initial.id,
        p_name: v.name,
        p_budget_amount: v.budget,
        p_budget_currency: v.currency,
        p_draw_at: locked ? undefined : v.drawAt.toISOString(),
        p_exchange_at: v.exchangeAt.toISOString(),
        p_hide_recipient: locked ? undefined : hideRecipient,
      });
      // При успехе кнопка остаётся занятой до перехода: иначе повторный клик успевал отправить форму ещё раз.
      if (error) {
        setPending(false);
        return setFormError(errorText(error));
      }
      router.push(`/groups/${initial.id}`);
      router.refresh();
    } else {
      const { data, error } = await supabase.rpc("create_group", {
        p_name: v.name,
        p_budget_amount: v.budget,
        p_budget_currency: v.currency,
        p_draw_at: v.drawAt.toISOString(),
        p_exchange_at: v.exchangeAt.toISOString(),
        p_hide_recipient: hideRecipient,
      });
      // Повторный клик, пока идёт переход, создавал вторую такую же группу.
      if (error || !data) {
        setPending(false);
        return setFormError(errorText(error));
      }
      router.push(`/groups/${data.id}`);
      router.refresh();
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label={t("name")} value={values.name} onChange={set("name")} maxLength={80} error={errors.name} placeholder={t("namePlaceholder")} />
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label={t("budget")} inputMode="decimal" value={values.budget} onChange={set("budget")} error={errors.budget} />
        <Select label={t("currency")} value={values.currency} onChange={set("currency")} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
      </div>
      <Field label={t("drawAt")} type="datetime-local" value={values.drawAt} onChange={set("drawAt")} error={errors.drawAt}
        disabled={locked} hint={locked ? t("drawLocked") : t("drawHint")} />
      <Field label={t("exchangeAt")} type="datetime-local" value={values.exchangeAt} onChange={set("exchangeAt")} error={errors.exchangeAt} />
      <fieldset className="flex flex-col gap-2" disabled={locked} aria-describedby={locked ? "mode-locked" : undefined}>
        <legend className="mb-1.5 text-sm font-semibold text-snow">{t("modeLabel")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([[false, "modeClassic", "modeClassicHint"], [true, "modeDouble", "modeDoubleHint"]] as const).map(([value, label, hint]) => (
            <label
              key={label}
              className={cn(
                "flex cursor-pointer gap-3 rounded-(--radius-control) bg-night-high p-4 ring-1 ring-inset ring-wire-strong transition-shadow",
                "has-[:checked]:ring-2 has-[:checked]:ring-amber has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-amber",
                locked && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name="secret-mode"
                className="mt-1 size-4 shrink-0 accent-amber"
                checked={hideRecipient === value}
                onChange={() => setHideRecipient(value)}
              />
              <span className="flex flex-col gap-1">
                <span className="font-semibold text-snow">{t(label)}</span>
                <span className="text-sm text-frost">{t(hint)}</span>
              </span>
            </label>
          ))}
        </div>
        {locked ? <p id="mode-locked" className="text-sm text-frost">{t("modeLocked")}</p> : null}
      </fieldset>
      {formError ? <p role="alert" className="text-sm text-berry">{formError}</p> : null}
      <Button type="submit" loading={pending}>{initial ? t("save") : t("create")}</Button>
    </form>
  );
}
