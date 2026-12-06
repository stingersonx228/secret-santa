import { useId, type TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string; error?: string };

export function TextArea({ label, hint, error, className, id, ...rest }: TextAreaProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-semibold text-ink">{label}</label>
      <textarea
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-24 rounded-(--radius-control) bg-night-high px-4 py-3 text-base text-ink ring-1 ring-inset ring-line-strong shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]",
          "transition-[box-shadow,background-color] duration-200 placeholder:text-muted/75 hover:ring-frost/50 focus:bg-[#313a51] focus:ring-2 focus:ring-pine focus:outline-none",
          error && "ring-2 ring-berry hover:ring-berry",
        )}
        {...rest}
      />
      {error ? <p id={`${inputId}-error`} role="alert" className="text-sm text-berry">{error}</p>
        : hint ? <p id={`${inputId}-hint`} className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
