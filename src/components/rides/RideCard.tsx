import Link from "next/link";
import { Car, Users } from "lucide-react";
import { MatchExplanation, VerdictBadge } from "@/components/find/MatchExplanation";
import { MiniRoute } from "@/components/journeys/MiniRoute";
import { VERDICT_LABELS, type MatchResult } from "@/lib/matching/match";
import type { SearchResult } from "@/lib/db/search";
import { routeNames } from "@/lib/db/rides";
import { formatClock, formatDay, formatINR, formatKm } from "@/utils/format";

/**
 * Journey card for search results (design system 7.3). The whole card links to the journey,
 * passing the passenger's part so the journey page can highlight it.
 * With a match result (Part 11) it also shows the verdict and a "Why" panel under the card.
 */
export function RideCard({
  result,
  seats,
  isOwn = false,
  match,
}: {
  result: SearchResult;
  seats: number;
  isOwn?: boolean;
  match?: MatchResult;
}) {
  const { ride, pickupIndex, dropoffIndex, freeSeats, estimatePaise } = result;
  const names = routeNames(ride);
  const from = names[pickupIndex] ?? ride.origin;
  const to = names[dropoffIndex] ?? ride.destination;
  const partial = pickupIndex !== 0 || dropoffIndex !== names.length - 1;
  const stops = ride.stops.map((s) => s.place_name);
  const initials = ride.publisher_name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .replace(".", "")
    .slice(0, 2)
    .toUpperCase();
  const href = `/rides/${ride.id}?from=${pickupIndex}&to=${dropoffIndex}&seats=${seats}`;

  return (
    <li>
      <Link
        href={href}
        className="group grid gap-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm transition-shadow duration-[120ms] hover:border-blue-200 hover:shadow-md sm:p-6"
        aria-label={`${match ? `${VERDICT_LABELS[match.verdict]}. ` : ""}${ride.origin} to ${ride.destination}, ${formatDay(ride.departure_date)} at ${formatClock(ride.departure_time)}, your part ${from} to ${to}, estimated share ${formatINR(estimatePaise, { alwaysShowPaise: estimatePaise % 100 !== 0 })}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-display text-xl font-bold">{formatClock(ride.departure_time)}</p>
            <p className="text-sm text-gray-500">{formatDay(ride.departure_date)}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {match ? <VerdictBadge verdict={match.verdict} /> : null}
            {isOwn ? (
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">Your journey</span>
            ) : null}
            {partial ? (
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600">Part of route</span>
            ) : null}
          </div>
        </div>

        <div>
          <p className="font-semibold">
            {ride.origin} → {ride.destination}
          </p>
          <p className="text-sm text-gray-500">{stops.length ? `via ${stops.join(", ")}` : "Direct, no stops"}</p>
        </div>

        <MiniRoute stops={names} fromIndex={pickupIndex} toIndex={dropoffIndex} />

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-700">
          <span className="font-medium text-blue-600">
            Your part: {from} → {to}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users aria-hidden="true" className="size-4" strokeWidth={1.75} />
            {freeSeats} {freeSeats === 1 ? "seat" : "seats"} free on your part
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Car aria-hidden="true" className="size-4" strokeWidth={1.75} />
            {ride.vehicle_category === "suv" ? "SUV" : "Car"}
          </span>
          <span>{formatKm(ride.total_distance_km)}</span>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-gray-200 pt-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-full bg-navy-700 text-[13px] font-semibold text-white" aria-hidden="true">
              {initials}
            </span>
            <div className="text-sm">
              <p className="font-semibold">{ride.publisher_name}</p>
              <p className="text-gray-500">Trip cost {formatINR(ride.estimated_total_cost_paise)}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500">
              Your estimated share{seats > 1 ? ` (${seats} seats)` : ""}
            </p>
            <p className="font-display text-2xl font-bold whitespace-nowrap tabular-nums">
              {formatINR(estimatePaise, { alwaysShowPaise: estimatePaise % 100 !== 0 })}
            </p>
          </div>
        </div>
      </Link>
      {match ? <MatchExplanation match={match} /> : null}
    </li>
  );
}
