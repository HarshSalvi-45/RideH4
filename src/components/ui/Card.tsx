import type { HTMLAttributes } from "react";
import { cn } from "@/utils/cn";

/** White surface with a subtle border and shadow (design system 7.3). */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6", className)} {...rest} />;
}

export function CardTitle({ className, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("font-sans text-lg font-semibold text-navy-900", className)} {...rest} />;
}
