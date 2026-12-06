"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { AlertIcon, PackageIcon } from "@/components/icons";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Shipment = { service: string; tracking: string; pickupCode: string };

type Props = {
  groupId: string;
  /** Пункт выдачи получателя: адрес без имени и id. */
  point: string | null;
  initial: Shipment | null;
  /** Дата отправки, отформатированная на сервере. */
  sentAtLabel: string | null;
};

/** Санта оформил доставку на себя и сообщает получателю трек-номер и код получения. Получатель не узнает, кто отправил. */
export function ShipmentForm({ groupId, point, initial, sentAtLabel }: Props) {
  const t = useTranslations("delivery");
  const errorText = useErrorText();
  const router = useRouter();
  const [form, setForm] = useState<Shipment>(initial ?? { service: "", tracking: "", pickupCode: "" });
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ msg: string; error: boolean } | null>(null);
  const sent = initial !== null;

  const save = async (next: Shipment, okMsg: string) => {
    setPending(true);
    setStatus(null);
    const { error } = await createClient().rpc("set_shipment", {
      p_group_id: groupId,
      p_service: next.service.trim(),
      p_tracking: next.tracking.trim(),
      p_pickup_code: next.pickupCode.trim(),
    });
    setPending(false);
    if (error) return setStatus({ msg: errorText(error), error: true });
    setStatus({ msg: okMsg, error: false });
    router.refresh();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.tracking.trim() && !form.pickupCode.trim()) return setStatus({ msg: t("needTracking"), error: true });
    void save(form, t("sentToast"));
  };

  const cancel = () => {
    const empty = { service: "", tracking: "", pickupCode: "" };
    setForm(empty);
    void save(empty, t("cancelled"));
  };

  const set = (key: keyof Shipment) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-amber/15 text-amber">
          <PackageIcon className="size-5" />
        </span>
        <div>
          <h2 className="text-xl font-bold text-ink">{t("giverTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{point ? t("giverLead") : t("giverNoPoint")}</p>
        </div>
      </div>

      {point ? (
        <>
          <div className="rounded-xl bg-night-high px-4 py-3 ring-1 ring-wire">
            <p className="text-sm text-muted">{t("giverPoint")}</p>
            <p className="break-words whitespace-pre-wrap font-semibold text-ink">{point}</p>
          </div>

          {sent && sentAtLabel ? (
            <p role="status" className="rounded-xl bg-mint/10 px-4 py-3 text-sm text-mint">{t("sentStatus", { date: sentAtLabel })}</p>
          ) : null}

          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <Field label={t("serviceLabel")} value={form.service} maxLength={60} onChange={set("service")} placeholder={t("servicePlaceholder")} />
            <Field label={t("trackingLabel")} value={form.tracking} maxLength={80} onChange={set("tracking")} autoComplete="off" />
            <Field label={t("codeLabel")} value={form.pickupCode} maxLength={40} onChange={set("pickupCode")} autoComplete="off" hint={t("codeHint")} />
            <p className="flex gap-2 text-sm text-gold-text">
              <AlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("trackingWarning")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={pending}>{sent ? t("update") : t("send")}</Button>
              {sent ? (
                <Button type="button" variant="ghost" onClick={cancel} disabled={pending}>
                  {t("cancel")}
                </Button>
              ) : null}
            </div>
            {status ? (
              <p role={status.error ? "alert" : "status"} className={status.error ? "text-sm text-coral" : "text-sm text-mint"}>
                {status.msg}
              </p>
            ) : null}
          </form>
        </>
      ) : null}
    </Card>
  );
}
