import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
  error?: string;
};

export function Field({ label, hint, error, className, id, ...rest }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={inputId} className="text-sm font-semibold text-snow">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "min-h-12 rounded-(--radius-control) bg-night-high px-4 text-base text-snow ring-1 ring-inset ring-wire-strong shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]",
          "transition-[box-shadow,background-color] duration-200 placeholder:text-frost/75 hover:ring-frost/50 focus:bg-[#313a51] focus:ring-2 focus:ring-amber focus:outline-none",
          error && "ring-2 ring-coral hover:ring-coral",
        )}
        {...rest}
      />
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="text-sm text-coral">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-frost">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
