"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { PackageIcon } from "@/components/icons";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

const MIN = 3;
const MAX = 300;

type Props = { groupId: string; initialPoint: string | null; recipientHidden: boolean };

/** Получатель указывает пункт выдачи или постамат. Адрес видит только его Тайный Санта, и только через RPC. */
export function DeliveryPointForm({ groupId, initialPoint, recipientHidden }: Props) {
  const t = useTranslations("delivery");
  const errorText = useErrorText();
  const router = useRouter();
  const [point, setPoint] = useState(initialPoint ?? "");
  const [saved, setSaved] = useState(initialPoint);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<{ msg: string; error: boolean } | null>(null);

  const save = async (value: string) => {
    setPending(true);
    setStatus(null);
    const { error } = await createClient().rpc("set_my_delivery_point", { p_group_id: groupId, p_point: value });
    setPending(false);
    if (error) return setStatus({ msg: errorText(error), error: true });
    setSaved(value || null);
    setStatus({ msg: value ? t("saved") : t("removed"), error: false });
    router.refresh();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = point.trim();
    if (value.length < MIN || value.length > MAX) return setStatus({ msg: t("pointInvalid"), error: true });
    void save(value);
  };

  const remove = () => {
    setPoint("");
    void save("");
  };

  return (
    <Card id="delivery">
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-amber/15 text-amber">
            <PackageIcon className="size-5" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-ink">{t("pointTitle")}</h2>
            <p className="mt-1 text-sm text-muted">{t("pointLead")}</p>
          </div>
        </div>
        <Field
          label={t("pointLabel")}
          value={point}
          maxLength={MAX}
          autoComplete="off"
          onChange={(e) => setPoint(e.target.value)}
          placeholder={t("pointPlaceholder")}
          hint={recipientHidden ? t("pointHintHidden") : t("pointHint")}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending} disabled={point.trim() === (saved ?? "")}>
            {t("save")}
          </Button>
          {saved ? (
            <Button type="button" variant="ghost" onClick={remove} disabled={pending}>
              {t("remove")}
            </Button>
          ) : null}
        </div>
        {status ? (
          <p role={status.error ? "alert" : "status"} className={status.error ? "text-sm text-coral" : "text-sm text-mint"}>
            {status.msg}
          </p>
        ) : null}
      </form>
    </Card>
  );
}
