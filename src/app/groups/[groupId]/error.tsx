"use client";

import { useTranslations } from "next-intl";
import { AlertIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { StateMessage } from "@/components/ui/StateMessage";

/** Сбой внутри группы: шапка и вкладки остаются, вместо экрана — ошибка с повтором. */
export default function GroupError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("common");
  return (
    <StateMessage
      tone="error"
      icon={<AlertIcon className="size-7" />}
      title={t("errorTitle")}
      text={t("errorText")}
      action={<Button onClick={() => retry()}>{t("retry")}</Button>}
    />
  );
}
