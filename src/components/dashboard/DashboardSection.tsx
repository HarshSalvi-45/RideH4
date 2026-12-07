import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/utils/cn";

/** Card with a heading, an optional action and its content. */
export function DashboardSection({
  id,
  title,
  description,
  action,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-20 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-sans text-lg font-semibold">
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-sm text-gray-500">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Loading placeholder shaped like a section with a few rows. */
export function SectionSkeleton({ title, rows = 2 }: { title: string; rows?: number }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6" aria-busy="true">
      <p className="font-sans text-lg font-semibold">{title}</p>
      <span className="sr-only" role="status">
        Loading {title.toLowerCase()}…
      </span>
      <div className="mt-4 grid gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid gap-2 rounded-md border border-gray-200 p-4">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-1.5 w-full" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Small empty state used inside dashboard sections. */
export function SectionEmpty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-1.5 rounded-md border border-dashed border-gray-300 px-4 py-8 text-center">
      <span className="text-gray-500" aria-hidden="true">
        {icon}
      </span>
      <p className="font-semibold">{title}</p>
      <p className="max-w-[44ch] text-sm text-gray-500">{text}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
