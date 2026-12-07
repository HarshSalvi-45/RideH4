import { cn } from "@/utils/cn";
import { formatClock, formatKm } from "@/utils/format";

export type TimelinePoint = { name: string; km: number; time?: string | null };

/**
 * Vertical route timeline (design system 7.4).
 * Stops in order with times, the distance of each stretch and, optionally, free seats per stretch.
 * `highlight` marks a passenger's part of the route [fromIndex, toIndex].
 */
export function RouteTimeline({
  points,
  freeSeats,
  totalSeats,
  highlight,
}: {
  points: TimelinePoint[];
  freeSeats?: number[];
  totalSeats?: number;
  highlight?: [number, number];
}) {
  const last = points.length - 1;
  const onSeg = (i: number) => (highlight ? i >= highlight[0] && i < highlight[1] : true);
  const onPoint = (i: number) => (highlight ? i >= highlight[0] && i <= highlight[1] : i === 0 || i === last);

  return (
    <div>
      <ol className="grid">
        {points.map((p, i) => {
          const next = points[i + 1];
          const stretchKm = next ? next.km - p.km : 0;
          const free = freeSeats?.[i];
          return (
            <li key={`${p.name}-${i}`} className="grid grid-cols-[24px_minmax(0,1fr)_auto] gap-x-3">
              {/* Dot and line */}
              <div className="relative flex justify-center">
                <span
                  className={cn(
                    "relative z-10 mt-1 size-3.5 rounded-full border-2",
                    onPoint(i)
                      ? i === 0 || (highlight && i === highlight[0])
                        ? "border-blue-500 bg-blue-500"
                        : "border-blue-500 bg-blue-50 ring-4 ring-blue-50"
                      : "border-gray-300 bg-white",
                  )}
                  aria-hidden="true"
                />
                {next ? (
                  <span
                    aria-hidden="true"
                    className={cn("absolute top-5 -bottom-1", onSeg(i) ? "w-1 bg-blue-500" : "w-0.5 bg-gray-300")}
                  />
                ) : null}
              </div>
              {/* Name and time */}
              <div className={cn("min-w-0", next ? "pb-6" : "")}>
                <p className="font-semibold break-words">{p.name}</p>
                <p className="text-[13px] text-gray-500">
                  {p.time ? `${formatClock(p.time)} · ` : ""}
                  {i === 0 ? "Start" : i === last ? "Destination" : `Stop ${i}`}
                </p>
              </div>
              {/* Stretch info */}
              <div className="text-right text-[13px]">
                {next ? (
                  <>
                    <p className={onSeg(i) && highlight ? "font-semibold text-blue-600" : "text-gray-700"}>{formatKm(stretchKm)}</p>
                    {free !== undefined && totalSeats !== undefined ? (
                      <p className={free === 0 ? "font-semibold text-error-600" : "text-gray-500"}>
                        {free === 0 ? "Full" : `${free} of ${totalSeats} free`}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="sr-only">
        Route: {points.map((p) => p.name).join(", then ")}. Total {formatKm(points[last]?.km ?? 0)}.
      </p>
    </div>
  );
}
