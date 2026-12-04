import type { HTMLAttributes } from "react";
import { cn } from "./cn";

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-(--radius-card) bg-paper p-5 shadow-card ring-1 ring-line sm:p-6", className)}
      {...rest}
    />
  );
}
