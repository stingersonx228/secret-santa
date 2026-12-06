import { useId, type SelectHTMLAttributes } from "react";
import { cn } from "./cn";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: Array<{ value: string; label: string }> };

export function Select({ label, options, className, id, ...rest }: SelectProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-semibold text-ink">{label}</label>
      {/* Своя стрелка вместо системной: та прилипала к самой кромке поля и игнорировала отступ. */}
      <div className="relative">
        <select
          id={inputId}
          className="min-h-12 w-full appearance-none rounded-(--radius-control) bg-night-high pr-11 pl-4 text-base text-ink ring-1 ring-inset ring-line-strong shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)] transition-[box-shadow,background-color] duration-200 hover:ring-frost/50 focus:bg-[#313a51] focus:ring-2 focus:ring-pine focus:outline-none disabled:opacity-55"
          {...rest}
        >
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-frost">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </div>
    </div>
  );
}
