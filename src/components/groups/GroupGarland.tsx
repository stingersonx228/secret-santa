import { getTranslations } from "next-intl/server";
import { Garland, type Bulb } from "@/components/garland/Garland";
import { Card } from "@/components/ui/Card";

type Member = { member_id: string; display_name: string | null; wishlist_filled: boolean; is_me: boolean; status: string };

const MAX_BULBS = 14;
// Больше 8 подписей под лампочками на телефоне налезают друг на друга: имена тогда есть только в списке и у экранного чтеца.
const MAX_CAPTIONS = 8;

/**
 * Живая гирлянда группы: лампочка на каждого участника, горит, когда вишлист заполнен.
 * Своя пустая лампочка пульсирует, после жеребьёвки горят все. Видно только то, что и так видно в списке участников.
 */
export async function GroupGarland({ members, drawn }: { members: Member[]; drawn: boolean }) {
  const t = await getTranslations("groups");
  const all = members.filter((m) => m.status === "active");
  const active = all.slice(0, MAX_BULBS);
  const bulbs: Bulb[] = active.map((m) => {
    const name = m.display_name ?? "?";
    const lit = drawn || m.wishlist_filled;
    return {
      id: m.member_id,
      state: lit ? "on" : m.is_me ? "pulse" : "off",
      // После жеребьёвки лампочка горит за участие в игре, а не за вишлист: подпись говорит то же, что и список.
      label: drawn ? t("bulbDrawn", { name }) : lit ? t("bulbFilled", { name }) : t("bulbEmpty", { name }),
      caption: active.length <= MAX_CAPTIONS ? name.split(/\s+/)[0]?.slice(0, 10) : undefined,
    };
  });
  // Счёт по всей группе, а не по лампочкам: в группе на 200 человек «горит 9 из 14» вводило бы в заблуждение.
  const lit = drawn ? all.length : all.filter((m) => m.wishlist_filled).length;
  const total = all.length;
  return (
    <Card className="flex flex-col gap-3 overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-ink">{t("garlandTitle")}</h2>
        <p className="text-sm text-muted">{t("garlandCount", { lit, total })}</p>
      </div>
      <Garland bulbs={bulbs} label={t("garlandLabel", { lit, total })} className="garland--live mx-auto max-w-2xl" />
      <p className="text-sm text-muted">
        {drawn ? t("garlandDrawn") : t("garlandHint")}
        {total > MAX_BULBS ? ` ${t("garlandShown", { shown: MAX_BULBS, total })}` : ""}
      </p>
    </Card>
  );
}
