"use client";

import { useTranslations } from "next-intl";
import { StatusToggle } from "./StatusToggle";
import { CartIcon, CheckIcon } from "@/components/icons";

/** «Подарок куплен»: видит только даритель и (числом) организатор. */
export function BoughtToggle({ groupId, bought }: { groupId: string; bought: boolean }) {
  const t = useTranslations("game");
  return (
    <StatusToggle
      groupId={groupId}
      rpc="set_bought"
      value={bought}
      onLabel={t("gift.boughtDone")}
      offLabel={t("gift.boughtMark")}
      onIcon={<CheckIcon className="size-5" />}
      offIcon={<CartIcon className="size-5" />}
    />
  );
}
