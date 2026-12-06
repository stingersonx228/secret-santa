import { getTranslations } from "next-intl/server";
import { AppBackdrop } from "@/components/AppBackdrop";
import { Spinner } from "@/components/ui/Spinner";

export default async function Loading() {
  const t = await getTranslations("common");
  return (
    <main className="flex flex-1 items-center justify-center py-24 text-amber">
      {/* Лес и во время загрузки: иначе между экранами мигает голый чёрный фон. */}
      <AppBackdrop />
      <Spinner className="[&>span]:size-8" label={t("loading")} />
    </main>
  );
}
