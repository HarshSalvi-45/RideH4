import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/utils/cn";

/**
 * Page-level empty state (design system section 8): centred icon, title, one-line explanation
 * and optional actions, in a dashed panel. Used by every list page so empty lists look the same.
 * Compact empty states inside dashboard cards use SectionEmpty.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid justify-items-center gap-2 rounded-lg border border-dashed border-gray-300 bg-white px-4 py-12 text-center",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-12 text-gray-500" strokeWidth={1.5} />
      <p className="text-lg font-semibold">{title}</p>
      {description ? <p className="max-w-[48ch] text-gray-500">{description}</p> : null}
      {action ? <div className="mt-3 grid justify-items-center gap-3">{action}</div> : null}
    </div>
  );
}
