import { getTranslations } from "next-intl/server";
import { Garland, type Bulb } from "@/components/garland/Garland";
import { Card } from "@/components/ui/Card";

type Member = { member_id: string; display_name: string | null; wishlist_filled: boolean; is_me: boolean; status: string };

const MAX_BULBS = 14;

/**
 * Живая гирлянда группы: лампочка на каждого участника, горит, когда вишлист заполнен.
 * Своя пустая лампочка пульсирует, после жеребьёвки горят все. Видно только то, что и так видно в списке участников.
 */
export async function GroupGarland({ members, drawn }: { members: Member[]; drawn: boolean }) {
  const t = await getTranslations("groups");
  const active = members.filter((m) => m.status === "active").slice(0, MAX_BULBS);
  const bulbs: Bulb[] = active.map((m) => {
    const name = m.display_name ?? "?";
    const lit = drawn || m.wishlist_filled;
    return {
      id: m.member_id,
      state: lit ? "on" : m.is_me ? "pulse" : "off",
      // После жеребьёвки лампочка горит за участие в игре, а не за вишлист: подпись говорит то же, что и список.
      label: drawn ? t("bulbDrawn", { name }) : lit ? t("bulbFilled", { name }) : t("bulbEmpty", { name }),
      caption: name.split(/\s+/)[0]?.slice(0, 10),
    };
  });
  const lit = bulbs.filter((b) => b.state === "on").length;
  return (
    <Card className="flex flex-col gap-3 overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-ink">{t("garlandTitle")}</h2>
        <p className="text-sm text-muted">{t("garlandCount", { lit, total: bulbs.length })}</p>
      </div>
      <Garland bulbs={bulbs} label={t("garlandLabel", { lit, total: bulbs.length })} className="garland--live mx-auto max-w-2xl" />
      <p className="text-sm text-muted">{drawn ? t("garlandDrawn") : t("garlandHint")}</p>
    </Card>
  );
}
