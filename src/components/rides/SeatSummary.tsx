import type { SeatSummary as SeatSummaryData } from "@/lib/db/rides";
import type { SegmentSeats } from "@/types/db";
import { cn } from "@/utils/cn";

/**
 * Seats card on the journey page (Part 13). All numbers come from the database
 * (ride_seat_summary and ride_segment_seats): only confirmed passengers occupy seats,
 * pending and rejected requests never do.
 */
export function SeatSummary({
  summary,
  stretches,
  pendingRequests,
}: {
  summary: SeatSummaryData;
  stretches: SegmentSeats[];
  /** Shown to the publisher only. */
  pendingRequests?: number;
}) {
  const items = [
    { label: "Total seats", value: summary.total_seats, note: "offered by the publisher" },
    {
      label: "Occupied",
      value: summary.occupied_seats,
      note: `${summary.confirmed_passengers} confirmed ${summary.confirmed_passengers === 1 ? "passenger" : "passengers"}`,
    },
    {
      label: "Remaining",
      value: summary.remaining_seats,
      note: stretches.length > 1 ? "free for the whole route" : "free",
      highlight: true,
    },
  ];

  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-3 gap-3">
        {items.map((i) => (
          <div key={i.label} className={cn("rounded-md p-3 sm:p-4", i.highlight ? "bg-blue-50" : "bg-gray-50")}>
            <dt className="text-sm text-gray-500">{i.label}</dt>
            <dd className="font-display text-2xl font-bold tabular-nums">{i.value}</dd>
            <dd className="text-xs text-gray-500">{i.note}</dd>
          </div>
        ))}
      </dl>

      {stretches.length > 1 ? (
        <div>
          <p className="text-sm font-semibold text-gray-700">Seats on each stretch</p>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th scope="col" className="py-1.5 font-medium">Stretch</th>
                <th scope="col" className="py-1.5 text-right font-medium">Occupied</th>
                <th scope="col" className="py-1.5 text-right font-medium">Free</th>
              </tr>
            </thead>
            <tbody>
              {stretches.map((s) => (
                <tr key={s.segment_index} className="border-b border-gray-100 last:border-0">
                  <td className="py-1.5">
                    {s.from_name} → {s.to_name}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{s.booked}</td>
                  <td className={cn("py-1.5 text-right font-semibold tabular-nums", s.free === 0 && "text-error-600")}>
                    {s.free === 0 ? "Full" : s.free}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {summary.remaining_seats === 0 && summary.most_free_on_a_stretch > 0 ? (
            <p className="mt-2 text-[13px] text-gray-700">
              No seat is free for the whole route, but up to {summary.most_free_on_a_stretch} can still join part of it.
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="text-[13px] text-gray-500">
        Only accepted passengers take seats.
        {pendingRequests ? ` ${pendingRequests} pending ${pendingRequests === 1 ? "request doesn't" : "requests don't"} hold a seat until you accept.` : " Pending requests don't hold a seat."}{" "}
        A seat is given back when a passenger cancels.
      </p>
    </div>
  );
}
