"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { GiftIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { TextArea } from "@/components/ui/TextArea";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import { parseAmount } from "./amount";

const OUTSIDE = "outside";

type Member = { member_id: string; display_name: string | null };

export function PoolCreateForm({ groupId, currency, members, startOpen = false }: {
  groupId: string;
  currency: string;
  /** Активные участники группы, кроме меня: кому можно собрать. */
  members: Member[];
  startOpen?: boolean;
}) {
  const t = useTranslations("pool");
  const errorText = useErrorText();
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const empty = { title: "", target: "", recipient: OUTSIDE, recipientName: "", note: "" };
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: "" }));
  };
  const outside = values.recipient === OUTSIDE;

  const schema = z
    .object({
      title: z.string().trim().min(1, t("titleInvalid")).max(120, t("titleInvalid")),
      target: z.string().transform((v, ctx) => {
        const n = parseAmount(v);
        if (n === null) ctx.addIssue({ code: "custom", message: t("amountInvalid") });
        return n ?? 0;
      }),
      // Получатель из группы приходит из списка, но всё равно проверяем: значение могли подменить в DOM.
      recipient: z.string().refine((r) => r === OUTSIDE || members.some((m) => m.member_id === r)),
      recipientName: z.string().trim().max(80, t("recipientNameInvalid")),
      note: z.string().trim().max(500, t("noteInvalid")),
    })
    .refine((v) => v.recipient !== OUTSIDE || v.recipientName.length > 0, { path: ["recipientName"], message: t("recipientNameInvalid") });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    const v = parsed.data;
    setErrors({});
    setFormError(null);
    setPending(true);
    const { error } = await createClient().rpc("create_pool", {
      p_group_id: groupId,
      p_title: v.title,
      p_target_amount: v.target,
      p_recipient_member_id: v.recipient === OUTSIDE ? undefined : v.recipient,
      p_recipient_name: v.recipient === OUTSIDE ? v.recipientName : undefined,
      p_note: v.note || undefined,
    });
    setPending(false);
    if (error) return setFormError(errorText(error));
    setValues(empty);
    setOpen(false);
    router.refresh();
  };

  if (!open) {
    return (
      <Button className="self-start" onClick={() => setOpen(true)}>
        <GiftIcon aria-hidden className="size-5" />
        {t("newPool")}
      </Button>
    );
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h2 className="text-xl font-bold text-ink">{t("newPool")}</h2>
        <Field label={t("giftTitle")} value={values.title} onChange={set("title")} maxLength={120} error={errors.title}
          placeholder={t("giftPlaceholder")} autoFocus />
        <Field label={t("target", { currency })} inputMode="decimal" value={values.target} onChange={set("target")} error={errors.target} />
        <Select
          label={t("recipient")}
          value={values.recipient}
          onChange={set("recipient")}
          options={[
            ...members.map((m) => ({ value: m.member_id, label: m.display_name ?? "?" })),
            { value: OUTSIDE, label: t("recipientOutside") },
          ]}
        />
        {outside ? (
          <Field label={t("recipientName")} value={values.recipientName} onChange={set("recipientName")} maxLength={80}
            error={errors.recipientName} placeholder={t("recipientNamePlaceholder")} />
        ) : (
          <p className="-mt-2 text-sm text-mint">{t("recipientHidden")}</p>
        )}
        <TextArea label={t("note")} value={values.note} onChange={set("note")} maxLength={500} error={errors.note}
          placeholder={t("notePlaceholder")} />
        {formError ? <p role="alert" className="text-sm text-berry">{formError}</p> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={pending}>{t("create")}</Button>
          <Button variant="ghost" onClick={() => { setOpen(false); setErrors({}); setFormError(null); }}>{t("cancel")}</Button>
        </div>
      </form>
    </Card>
  );
}
