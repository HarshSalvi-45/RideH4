import { ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

/**
 * The route in reading order: Pune → Satara → Karad → Sangli,
 * each place labelled Start, Stop 1, Stop 2…, Destination. Wraps on small screens.
 * `highlight` marks the passenger's part [fromIndex, toIndex].
 */
export function RouteStrip({ names, highlight }: { names: string[]; highlight?: [number, number] }) {
  const last = names.length - 1;
  return (
    <ol className="flex flex-wrap items-center gap-x-1 gap-y-2" aria-label={`Route: ${names.join(" to ")}`}>
      {names.map((n, i) => {
        const on = highlight ? i >= highlight[0] && i <= highlight[1] : false;
        return (
          <li key={`${n}-${i}`} className="flex items-center gap-1">
            <span
              className={cn(
                "inline-flex flex-col rounded-md border px-2.5 py-1 leading-tight",
                on ? "border-blue-600 bg-blue-50" : "border-gray-200 bg-white",
              )}
            >
              <span className={cn("text-[11px] font-semibold", on ? "text-blue-600" : "text-gray-500")}>
                {i === 0 ? "Start" : i === last ? "Destination" : `Stop ${i}`}
              </span>
              <span className="font-semibold">{n}</span>
            </span>
            {i < last ? <ChevronRight aria-hidden="true" className="size-4 text-gray-500" /> : null}
          </li>
        );
      })}
    </ol>
  );
}
