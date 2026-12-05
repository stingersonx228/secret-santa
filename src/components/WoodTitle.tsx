import type { ReactNode } from "react";
import { cn } from "./ui/cn";

/** Заголовок экрана на деревянной вывеске со снежной шапкой, как на лендинге. Разгорается при открытии. */
export function WoodTitle({ children, kicker, className }: { children: ReactNode; kicker?: string; className?: string }) {
  return (
    <div className={cn("wood-sign-wrap relative inline-block max-w-full", className)}>
      <div className="wood-sign wood-sign--glow paint relative px-5 pt-4 pb-3 sm:px-7">
        {kicker ? <p className="paint-soft text-sm">{kicker}</p> : null}
        <h1 className="font-display text-3xl leading-tight font-extrabold break-words sm:text-4xl">{children}</h1>
      </div>
    </div>
  );
}
