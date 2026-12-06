import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("surface-card rounded-(--radius-card) bg-night-raised p-5 shadow-card ring-1 ring-wire sm:p-6", className)}
      {...rest}
    />
  );
}
