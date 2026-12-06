import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/Card";
import { SparklesIcon } from "@/components/icons";

/** Благодарность получателя глазами его Санты. Фото по подписанной ссылке на час. */
export async function ThanksCard({ body, photoUrl }: { body: string; photoUrl: string | null }) {
  const t = await getTranslations("game");
  return (
    <Card className="flex flex-col gap-3 ring-1 ring-amber/40">
      <div className="flex items-center gap-2 text-amber">
        <SparklesIcon aria-hidden className="size-5" />
        <h2 className="text-xl font-bold">{t("thanks.receivedTitle")}</h2>
      </div>
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- приватный бакет, подписанная ссылка
        <img src={photoUrl} alt={t("thanks.photoAlt")} className="max-h-[60dvh] w-full rounded-xl bg-night-high object-contain" />
      ) : null}
      <p className="text-lg break-words whitespace-pre-wrap text-snow">{body}</p>
    </Card>
  );
}
