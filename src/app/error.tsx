"use client";

import { useTranslations } from "next-intl";
import { AppBackdrop } from "@/components/AppBackdrop";
import { AlertIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { StateMessage } from "@/components/ui/StateMessage";

export default function RouteError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("common");
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4">
      <AppBackdrop />
      <StateMessage
        tone="error"
        icon={<AlertIcon className="size-7" />}
        title={t("errorTitle")}
        text={t("errorText")}
        action={<Button onClick={() => retry()}>{t("retry")}</Button>}
      />
    </main>
  );
}
