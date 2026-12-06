import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PackageIcon } from "@/components/icons";

type Props = {
  groupId: string;
  point: string | null;
  shipment: { service: string; tracking: string; pickupCode: string } | null;
  sentAtLabel: string | null;
};

/** Получатель видит, что Санта отправил подарок: служба, трек и код получения. Ничего о том, кто отправил. */
export async function IncomingShipment({ groupId, point, shipment, sentAtLabel }: Props) {
  const t = await getTranslations("delivery");
  const editHref = `/groups/${groupId}/wishlist#delivery`;

  if (shipment) {
    const rows = [
      { label: t("incomingService"), value: shipment.service },
      { label: t("incomingTracking"), value: shipment.tracking },
      { label: t("incomingCode"), value: shipment.pickupCode },
    ].filter((r) => r.value);
    return (
      <Card className="flex flex-col gap-4 ring-amber/40">
        <div className="flex items-start gap-3">
          <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-amber/15 text-amber">
            <PackageIcon className="size-5" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-ink">{t("incomingTitle")}</h2>
            {sentAtLabel ? <p className="mt-1 text-sm text-muted">{t("incomingSentAt", { date: sentAtLabel })}</p> : null}
          </div>
        </div>
        <dl className="flex flex-col gap-2">
          {rows.map((r) => (
            <div key={r.label} className="rounded-xl bg-night-high px-4 py-3 ring-1 ring-wire">
              <dt className="text-sm text-muted">{r.label}</dt>
              <dd className="font-mono text-lg font-semibold break-all text-ink select-all">{r.value}</dd>
            </div>
          ))}
        </dl>
        {point ? <p className="text-sm break-words text-muted">{t("incomingPoint", { point })}</p> : null}
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-night-high text-frost">
          <PackageIcon className="size-5" />
        </span>
        <div>
          <h2 className="text-xl font-bold text-ink">{t("pointTitle")}</h2>
          <p className="mt-1 text-sm text-muted">{point ? t("incomingWait") : t("incomingNoPoint")}</p>
        </div>
      </div>
      {point ? <p className="text-sm break-words text-muted">{t("incomingPoint", { point })}</p> : null}
      <Link href={editHref} className={buttonClasses("ghost", "md", "self-start")}>
        {point ? t("editPoint") : t("setPoint")}
      </Link>
    </Card>
  );
}
