"use client";

import { useTranslations } from "next-intl";
import { StatusToggle } from "./StatusToggle";

/** «Подарок получен»: отмечает получатель. */
export function ReceivedToggle({ groupId, received }: { groupId: string; received: boolean }) {
  const t = useTranslations("game");
  return (
    <StatusToggle
      groupId={groupId}
      rpc="set_received"
      value={received}
      onLabel={t("santa.receivedDone")}
      offLabel={t("santa.receivedMark")}
      onIcon="🎉"
      offIcon="📦"
    />
  );
}
