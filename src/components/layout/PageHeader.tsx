import type { ReactNode } from "react";

/** Title, one-line description and the page's main action (design system 9.3). */
export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 py-6 sm:flex-row sm:items-end sm:justify-between lg:py-10">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold lg:text-4xl">{title}</h1>
        {description ? <p className="mt-2 max-w-[62ch] text-gray-500">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
