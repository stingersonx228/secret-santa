import Link from "next/link";
import { getFormatter, getNow, getTranslations } from "next-intl/server";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type Props = {
  groupId: string;
  open: boolean;
  organizer: boolean;
  activeCount: number;
  myWishlistFilled: boolean;
  drawAt: string;
  exchangeAt: string;
  /** Только своя пара: кому я дарю и куплен ли подарок. */
  giftee: { name: string | null; bought: boolean } | null;
};

const MIN_MEMBERS = 3;

/**
 * «Что дальше»: одна понятная подсказка и одна главная кнопка для текущего этапа обмена.
 * Ничего не раскрывает сверх того, что пользователь и так видит на своих вкладках.
 */
export async function NextStep({ groupId, open, organizer, activeCount, myWishlistFilled, drawAt, exchangeAt, giftee }: Props) {
  const t = await getTranslations("groups.next");
  const format = await getFormatter();
  const when = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long", timeStyle: "short" });
  const base = `/groups/${groupId}`;
  const exchangeCame = (await getNow()).getTime() >= new Date(exchangeAt).getTime();

  let title: string;
  let text: string;
  let action: { href: string; label: string } | null = null;

  if (open && !myWishlistFilled) {
    title = t("wishlistTitle");
    text = t("wishlistText");
    action = { href: `${base}/wishlist`, label: t("wishlistCta") };
  } else if (open && organizer && activeCount < MIN_MEMBERS) {
    title = t("inviteTitle");
    text = t("inviteText", { count: MIN_MEMBERS - activeCount });
    action = { href: "#invite", label: t("inviteCta") };
  } else if (open && organizer) {
    title = t("drawTitle");
    text = t("drawText", { date: when(drawAt) });
    action = { href: `${base}/draw`, label: t("drawCta") };
  } else if (open) {
    title = t("waitTitle");
    text = t("waitText", { date: when(drawAt) });
  } else if (exchangeCame) {
    title = t("revealTitle");
    text = t("revealText");
    action = { href: `${base}/reveal`, label: t("revealCta") };
  } else if (giftee && !giftee.bought) {
    title = giftee.name === null ? t("giftTitleHidden") : t("giftTitle", { name: giftee.name });
    text = t("giftText", { date: when(exchangeAt) });
    action = { href: `${base}/gift`, label: t("giftCta") };
  } else if (giftee) {
    title = t("boughtTitle");
    text = t("boughtText", { date: when(exchangeAt) });
    action = { href: `${base}/santa`, label: t("santaCta") };
  } else {
    title = t("santaTitle");
    text = t("santaText", { date: when(exchangeAt) });
    action = { href: `${base}/santa`, label: t("santaCta") };
  }

  return (
    <Card className="flex flex-col gap-3 ring-amber/40">
      <p className="text-sm font-semibold text-amber">{t("kicker")}</p>
      <h2 className="text-2xl font-bold text-ink">{title}</h2>
      <p className="text-muted">{text}</p>
      {action ? (
        <Link href={action.href} className={buttonClasses("primary", "md", "self-start")}>
          {action.label}
        </Link>
      ) : null}
    </Card>
  );
}
