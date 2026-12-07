import { cn } from "@/utils/cn";

/** Shimmering placeholder block. Size it with width/height classes. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-shimmer rounded-sm bg-[length:200%_100%]",
        "bg-[linear-gradient(90deg,var(--color-gray-100)_0%,var(--color-gray-25)_50%,var(--color-gray-100)_100%)]",
        className,
      )}
    />
  );
}

/** Skeleton shaped like a journey card, for result lists. */
export function JourneyCardSkeleton() {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="grid gap-3">
        <Skeleton className="h-6 w-2/5" />
        <Skeleton className="h-1.5 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <div className="flex items-center justify-between pt-2">
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-7 w-24" />
        </div>
      </div>
    </div>
  );
}
