import { cn } from "@/utils/cn";

const sizes = { sm: "size-4 border-2", md: "size-6 border-2", lg: "size-10 border-[3px]" } as const;

/** Small inline spinner. Decorative unless a label is given. */
export function Spinner({ size = "md", label, className }: { size?: keyof typeof sizes; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center", className)} role={label ? "status" : undefined}>
      <span
        aria-hidden="true"
        className={cn("animate-spin rounded-full border-current border-t-transparent opacity-80", sizes[size])}
      />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
