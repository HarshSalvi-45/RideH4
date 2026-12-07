import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { cn } from "@/utils/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "danger-outline"
  | "on-dark"
  | "outline-on-dark"
  | "ghost-on-dark";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md border font-semibold whitespace-nowrap " +
  "transition-colors duration-[120ms] ease-brand select-none " +
  "disabled:cursor-not-allowed disabled:border-transparent disabled:bg-gray-100 disabled:text-gray-500 disabled:shadow-none " +
  "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "border-transparent bg-blue-600 text-white hover:bg-blue-700 active:translate-y-px",
  secondary: "border-gray-300 bg-white text-navy-900 hover:bg-gray-50",
  ghost: "border-transparent bg-transparent text-blue-600 hover:bg-blue-50",
  danger: "border-transparent bg-error-600 text-white hover:brightness-95",
  "danger-outline": "border-error-600 bg-white text-error-600 hover:bg-error-50",
  "on-dark": "border-transparent bg-white text-navy-900 hover:bg-blue-50",
  // Second action on navy backgrounds: navy fill, light border, white text
  "outline-on-dark": "border-gray-300/40 bg-navy-800 text-white hover:border-gray-300/70 hover:bg-navy-700",
  // Low-emphasis action on navy backgrounds
  "ghost-on-dark": "border-transparent bg-transparent text-white hover:bg-navy-800",
};

const sizes: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 text-sm",
  md: "min-h-11 px-4 text-[15px]",
  lg: "min-h-13 px-[22px] text-base",
};

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  fullWidth = false,
  className?: string,
) {
  return cn(base, variants[variant], sizes[size], fullWidth && "w-full", className);
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  icon?: ReactNode;
};

/** The one button component. Use one primary button per screen. */
export function Button({
  variant = "primary",
  size = "md",
  fullWidth,
  loading = false,
  icon,
  className,
  disabled,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, fullWidth, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size="sm" /> : icon}
      {children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  icon?: ReactNode;
};

/** A link styled as a button, for navigation actions. */
export function ButtonLink({
  variant = "primary",
  size = "md",
  fullWidth,
  icon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses(variant, size, fullWidth, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
