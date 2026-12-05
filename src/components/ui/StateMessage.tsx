import type { ReactNode } from "react";
import { cn } from "./cn";

type Tone = "empty" | "error";

/** Пустое состояние и ошибка: одинаковая вёрстка, разный тон. */
export function StateMessage({
  tone = "empty",
  icon,
  title,
  text,
  action,
  className,
}: {
  tone?: Tone;
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn("flex flex-col items-center gap-3 px-4 py-10 text-center", className)}
    >
      {icon ? (
        <div
          aria-hidden
          className={cn(
            "grid size-14 place-items-center rounded-full",
            tone === "error" ? "bg-coral/15 text-coral" : "bg-amber/15 text-amber",
          )}
        >
          {icon}
        </div>
      ) : null}
      <h2 className="text-2xl font-bold text-snow">{title}</h2>
      {text ? <p className="max-w-sm text-frost">{text}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
