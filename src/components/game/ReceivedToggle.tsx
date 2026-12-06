"use client";

import { useTranslations } from "next-intl";
import { StatusToggle } from "./StatusToggle";
import { PackageIcon, SparklesIcon } from "@/components/icons";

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
      onIcon={<SparklesIcon className="size-5" />}
      offIcon={<PackageIcon className="size-5" />}
    />
  );
}
