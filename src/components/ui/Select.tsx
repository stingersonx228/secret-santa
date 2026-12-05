import { useId, type SelectHTMLAttributes } from "react";
import { cn } from "./cn";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: Array<{ value: string; label: string }> };

export function Select({ label, options, className, id, ...rest }: SelectProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-semibold text-ink">{label}</label>
      <select
        id={inputId}
        className="min-h-12 rounded-(--radius-control) bg-paper px-4 text-base text-ink ring-1 ring-inset ring-line-strong focus:ring-2 focus:ring-pine focus:outline-none"
        {...rest}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
