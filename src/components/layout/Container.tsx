import type { HTMLAttributes } from "react";
import { cn } from "@/utils/cn";

/** Centres content at 1200 px with the design system's side padding. */
export function Container({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mx-auto w-full max-w-[1200px] px-4 lg:px-8", className)} {...rest} />;
}
