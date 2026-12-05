"use client";

import { useTranslations } from "next-intl";
import { errorCode } from "@/lib/errors";

/** Текст ошибки RPC на языке интерфейса (контракт §0.1). */
export function useErrorText() {
  const t = useTranslations("errors");
  return (error: Parameters<typeof errorCode>[0]) => t(errorCode(error));
}
