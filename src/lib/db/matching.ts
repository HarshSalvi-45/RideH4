import "server-only";
import { createClient } from "@/lib/supabase/server";
import { matchJourney, rankResults, type JourneyForMatch, type MatchResult } from "@/lib/matching/match";
import { PLACES } from "@/lib/places";
import type { SearchQuery } from "@/lib/rides/search";
import { addDays, nowInIndia } from "@/lib/rides/validation";
import type { ActionResult } from "@/types";
import type { RideRow, RideWithStops, SegmentSeats } from "@/types/db";
import { friendlyDbError } from "./errors";
import { estimateContribution, RIDE_COLUMNS, withStopsAndNames } from "./rides";
import type { SearchResult } from "./search";

export type MatchedRide = SearchResult & { match: MatchResult };

export type MatchOutcome = {
  /** Compatible first, then potentially compatible. */
  matches: MatchedRide[];
  /** Journeys that were checked but don't fit, with the reason. */
  rejected: { ride: RideWithStops; match: MatchResult }[];
  checked: number;
};

/**
 * Route compatibility matching for Find Ride (Part 11).
 *
 * 1. Loads candidate journeys from the database: open or full, upcoming, within one day of the
 *    chosen date (or any upcoming date), with the vehicle and departure-range filters applied.
 * 2. Loads free seats per stretch from ride_segment_seats (the same numbers joining uses).
 * 3. Classifies every candidate with the rule-based matcher in src/lib/matching/match.ts.
 * 4. Asks the database for the estimated share on compatible and potential journeys.
 *
 * Runs as the current user or visitor, so Row Level Security applies.
 */
export async function matchRides(q: SearchQuery, limit = 100): Promise<ActionResult<MatchOutcome>> {
  const supabase = await createClient();
  const now = nowInIndia();

  let query = supabase.from("rides").select(RIDE_COLUMNS).in("status", ["open", "full"]);
  if (q.date) {
    const start = addDays(q.date, -1);
    query = query.gte("departure_date", start < now.date ? now.date : start).lte("departure_date", addDays(q.date, 1));
  } else {
    query = query.gte("departure_date", now.date);
  }
  if (q.vehicle) query = query.eq("vehicle_category", q.vehicle);
  if (q.after) query = query.gte("departure_time", q.after);
  if (q.before) query = query.lte("departure_time", q.before);

  const { data, error } = await query.order("departure_date").order("departure_time").limit(limit);
  if (error) return { ok: false, error: friendlyDbError(error) };
  const rides = await withStopsAndNames((data ?? []) as unknown as RideRow[]);

  const seatRows = await Promise.all(
    rides.map(async (r) => {
      const { data: segs, error: segErr } = await supabase.rpc("ride_segment_seats", { p_ride: r.id });
      return segErr ? null : ((segs ?? []) as SegmentSeats[]);
    }),
  );

  const checkedRides = rides.map((ride, i) => {
    const segs = seatRows[i];
    const journey: JourneyForMatch = {
      id: ride.id,
      origin: ride.origin,
      destination: ride.destination,
      stops: ride.stops.map((s) => ({ name: s.place_name, time: s.planned_time, kmFromOrigin: s.km_from_origin })),
      totalKm: ride.total_distance_km,
      date: ride.departure_date,
      time: ride.departure_time,
      status: ride.status,
      freeSeats: segs
        ? [...segs].sort((a, b) => a.segment_index - b.segment_index).map((s) => s.free)
        : Array.from({ length: ride.stops.length + 1 }, () => 0),
    };
    const match = matchJourney(journey, { from: q.from, to: q.to, date: q.date || undefined, time: q.time || undefined, seats: q.seats }, {
      now,
      places: PLACES,
    });
    return { ride, match, date: ride.departure_date, time: ride.departure_time };
  });

  const ranked = rankResults(checkedRides.map((c) => ({ ...c, result: c.match })));
  const good = ranked.filter((c) => c.match.verdict !== "not_compatible");

  const estimates = await Promise.all(
    good.map((c) =>
      c.match.pickupIndex !== null && c.match.dropoffIndex !== null
        ? estimateContribution(c.ride.id, c.match.pickupIndex, c.match.dropoffIndex, q.seats)
        : Promise.resolve({ ok: false as const, error: "" }),
    ),
  );

  return {
    ok: true,
    data: {
      matches: good.map((c, i) => {
        const est = estimates[i];
        return {
          ride: c.ride,
          pickupIndex: c.match.pickupIndex ?? 0,
          dropoffIndex: c.match.dropoffIndex ?? c.ride.stops.length + 1,
          freeSeats: c.match.freeOnPart ?? 0,
          estimatePaise: est && est.ok ? est.data : 0,
          match: c.match,
        };
      }),
      rejected: ranked.filter((c) => c.match.verdict === "not_compatible").map((c) => ({ ride: c.ride, match: c.match })),
      checked: rides.length,
    },
  };
}
