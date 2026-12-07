import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { SearchQuery } from "@/lib/rides/search";
import type { ActionResult } from "@/types";
import type { RideRow, RideWithStops } from "@/types/db";
import { friendlyDbError } from "./errors";
import { RIDE_COLUMNS, withStopsAndNames } from "./rides";

export type SearchResult = {
  ride: RideWithStops;
  pickupIndex: number;
  dropoffIndex: number;
  /** Seats free on every stretch of the passenger's part. */
  freeSeats: number;
  /** Estimated share for the requested seats, in paise (calculated by the database). */
  estimatePaise: number;
};

type SearchRow = {
  ride_id: string;
  pickup_index: number;
  dropoff_index: number;
  free_seats: number;
  estimated_contribution_paise: number;
};

/**
 * Finds compatible journeys with the database function search_rides
 * (partial routes, seats per stretch, filters). Only open, upcoming journeys with
 * enough free seats are returned. Runs as the current user or visitor.
 */
export async function searchRides(q: SearchQuery, limit = 50): Promise<ActionResult<SearchResult[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_rides", {
    p_from: q.from || null,
    p_to: q.to || null,
    p_date: q.date || null,
    p_seats: q.seats,
    p_vehicle: q.vehicle || null,
    p_time_from: q.after || null,
    p_time_to: q.before || null,
    p_preferred_time: q.time || null,
    p_limit: limit,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  const rows = (data ?? []) as SearchRow[];
  if (rows.length === 0) return { ok: true, data: [] };

  const { data: rides, error: rideErr } = await supabase
    .from("rides")
    .select(RIDE_COLUMNS)
    .in("id", rows.map((r) => r.ride_id));
  if (rideErr) return { ok: false, error: friendlyDbError(rideErr) };
  const full = await withStopsAndNames((rides ?? []) as unknown as RideRow[]);
  const byId = new Map(full.map((r) => [r.id, r]));

  // Keep the order chosen by the database (closest time, then soonest)
  return {
    ok: true,
    data: rows.flatMap((r) => {
      const ride = byId.get(r.ride_id);
      return ride
        ? [
            {
              ride,
              pickupIndex: r.pickup_index,
              dropoffIndex: r.dropoff_index,
              freeSeats: r.free_seats,
              estimatePaise: Number(r.estimated_contribution_paise),
            },
          ]
        : [];
    }),
  };
}
