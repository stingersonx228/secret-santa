// Коды ошибок контракта (§0.1). Всё неизвестное показываем как UNKNOWN.
export const ERROR_CODES = [
  "NOT_AUTHENTICATED", "VALIDATION_FAILED", "NOT_FOUND", "NOT_MEMBER", "NOT_ORGANIZER", "INVITE_INVALID",
  "JOIN_CLOSED", "GROUP_LOCKED", "TOO_FEW_MEMBERS", "DRAW_ALREADY_DONE", "DRAW_IMPOSSIBLE", "NO_ASSIGNMENT",
  "REVEAL_NOT_YET", "ALREADY_REVEALED", "OWNER_MUST_TRANSFER", "CANNOT_REMOVE_SELF", "RATE_LIMITED",
  "DEMO_ACCOUNT", "UNFURL_FAILED", "UNKNOWN",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

type MaybeError = { message?: string; code?: string; status?: number } | null | undefined;

export function errorCode(error: MaybeError): ErrorCode {
  if (!error) return "UNKNOWN";
  const known = (ERROR_CODES as readonly string[]).includes(error.message ?? "");
  if (known) return error.message as ErrorCode;
  if (error.code === "42501" || error.code === "PGRST301" || error.status === 401) return "NOT_AUTHENTICATED";
  if (error.status === 429) return "RATE_LIMITED";
  return "UNKNOWN";
}

/** Только относительные пути внутри сайта, чтобы ?next= нельзя было увести на чужой домен. */
export function safeNext(value: string | null | undefined, fallback = "/groups"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
