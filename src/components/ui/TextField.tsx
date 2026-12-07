import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/utils/cn";

export const inputClasses = (hasError: boolean, extra?: string) =>
  cn(
    "h-12 w-full rounded-md border bg-white px-3 text-base text-navy-900 placeholder:text-gray-500",
    "focus:outline-none focus:ring-[3px] disabled:cursor-not-allowed disabled:bg-gray-100",
    hasError ? "border-error-600 focus:ring-error-600/20" : "border-gray-200 focus:border-blue-500 focus:ring-blue-500/25",
    extra,
  );

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="flex items-start gap-1.5 text-[13px] text-error-600">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {message}
    </p>
  );
}

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  prefix?: string;
};

/** Labelled text input with hint and error (design system 7.2). */
export function TextField({ label, error, hint, optional, prefix, className, required, ...rest }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint ? hintId : null, error ? errId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional ? <span className="font-normal text-gray-500"> (optional)</span> : null}
        {required ? <span className="sr-only"> (required)</span> : null}
      </label>
      <div className={prefix ? "flex" : undefined}>
        {prefix ? (
          <span className="inline-flex items-center rounded-l-md border border-r-0 border-gray-200 bg-gray-50 px-3 text-gray-700">
            {prefix}
          </span>
        ) : null}
        <input
          id={id}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClasses(Boolean(error), prefix ? "rounded-l-none" : undefined)}
          {...rest}
        />
      </div>
      {hint ? (
        <p id={hintId} className="text-[13px] text-gray-500">
          {hint}
        </p>
      ) : null}
      <FieldError id={errId} message={error} />
    </div>
  );
}
