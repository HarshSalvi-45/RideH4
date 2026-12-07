import { cn } from "@/utils/cn";

/**
 * Compact horizontal route line (design system 7.3).
 * Stops between `fromIndex` and `toIndex` are highlighted as the passenger's part.
 */
export function MiniRoute({
  stops,
  fromIndex,
  toIndex,
  onDark = false,
}: {
  stops: string[];
  fromIndex?: number;
  toIndex?: number;
  onDark?: boolean;
}) {
  const inPart = (i: number) => fromIndex !== undefined && toIndex !== undefined && i >= fromIndex && i <= toIndex;
  const segOn = (i: number) => fromIndex !== undefined && toIndex !== undefined && i >= fromIndex && i < toIndex;

  return (
    <div>
      <div className="flex items-center" aria-hidden="true">
        {stops.map((s, i) => (
          <div key={`${s}-${i}`} className={cn("flex items-center", i < stops.length - 1 && "flex-1")}>
            <span
              className={cn(
                "size-2.5 shrink-0 rounded-full border-2",
                inPart(i) ? "border-blue-500 bg-blue-500" : onDark ? "border-gray-300 bg-navy-900" : "border-gray-300 bg-white",
              )}
            />
            {i < stops.length - 1 ? (
              <span className={cn("flex-1", segOn(i) ? "h-1 bg-blue-500" : "h-0.5 bg-gray-300")} />
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-2 text-[13px]">
        {stops.map((s, i) => (
          <span
            key={`${s}-label-${i}`}
            className={cn(
              "min-w-0 truncate",
              i === 0 ? "text-left" : i === stops.length - 1 ? "text-right" : "hidden text-center sm:inline",
              inPart(i) || fromIndex === undefined ? "font-semibold" : onDark ? "text-gray-300" : "text-gray-500",
            )}
          >
            {s}
          </span>
        ))}
      </div>
      <p className="sr-only">Route: {stops.join(" to ")}</p>
    </div>
  );
}
