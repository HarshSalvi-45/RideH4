import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";
import type { JoinRequestRow, RideRow, RideWithStops, SegmentSeats } from "@/types/db";
import { friendlyDbError } from "./errors";
import { RIDE_COLUMNS, routeNames, todayInIndia, withStopsAndNames } from "./rides";

/**
 * Join Requests page (Part 12): reading requests.
 * Runs as the logged-in user, so Row Level Security decides what is visible:
 * a passenger sees only their own requests, a publisher sees requests on their own journeys.
 * Every change (send, accept, decline, withdraw) goes through a database function.
 */

export type IncomingRequest = {
  request: JoinRequestRow;
  passengerName: string;
  fromName: string;
  toName: string;
  /** For pending requests: whether seats are still free on every stretch of the requested part. */
  seatsAvailable: boolean;
  /** For pending requests that no longer fit: the first stretch that is short of seats. */
  shortOn: string | null;
};

export type IncomingGroup = { ride: RideWithStops; requests: IncomingRequest[]; pending: number };

export type SentRequest = { request: JoinRequestRow; ride: RideWithStops; fromName: string; toName: string };

const STATUS_ORDER: Record<string, number> = { pending: 0, accepted: 1, rejected: 2, withdrawn: 3, cancelled: 4, expired: 5 };

/** Requests on journeys I published, grouped by journey: upcoming journeys first. */
export async function listIncomingRequests(userId: string): Promise<ActionResult<IncomingGroup[]>> {
  try {
    const supabase = await createClient();
    const { data: rideRows, error: rideErr } = await supabase
      .from("rides")
      .select(RIDE_COLUMNS)
      .eq("publisher_id", userId)
      .order("departure_date", { ascending: false })
      .limit(50);
    if (rideErr) throw rideErr;
    const rides = await withStopsAndNames((rideRows ?? []) as unknown as RideRow[]);
    if (rides.length === 0) return { ok: true, data: [] };

    const { data: reqRows, error: reqErr } = await supabase
      .from("join_requests")
      .select("*")
      .in(
        "ride_id",
        rides.map((r) => r.id),
      )
      .order("created_at", { ascending: false });
    if (reqErr) throw reqErr;
    const requests = (reqRows ?? []) as JoinRequestRow[];
    if (requests.length === 0) return { ok: true, data: [] };

    // Display names only (public_profiles view): no email or phone number
    const { data: people } = await supabase
      .from("public_profiles")
      .select("id, display_name")
      .in("id", [...new Set(requests.map((r) => r.passenger_id))]);
    const nameOf = new Map<string, string>(
      ((people ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]),
    );

    // Free seats per stretch, only for journeys that have something to decide
    const withPending = [...new Set(requests.filter((r) => r.status === "pending").map((r) => r.ride_id))];
    const seatsByRide = new Map<string, SegmentSeats[]>();
    await Promise.all(
      withPending.map(async (rideId) => {
        const { data } = await supabase.rpc("ride_segment_seats", { p_ride: rideId });
        seatsByRide.set(rideId, (data ?? []) as SegmentSeats[]);
      }),
    );

    const groups: IncomingGroup[] = rides.flatMap((ride) => {
      const mine = requests.filter((r) => r.ride_id === ride.id);
      if (mine.length === 0) return [];
      const names = routeNames(ride);
      const segs = seatsByRide.get(ride.id) ?? [];
      const items = mine
        .map((request) => {
          const short =
            request.status === "pending"
              ? segs.find(
                  (s) =>
                    s.segment_index >= request.pickup_index &&
                    s.segment_index < request.dropoff_index &&
                    s.free < request.seats_requested,
                )
              : undefined;
          return {
            request,
            passengerName: nameOf.get(request.passenger_id) ?? "A member",
            fromName: names[request.pickup_index] ?? "",
            toName: names[request.dropoff_index] ?? "",
            seatsAvailable: !short,
            shortOn: short ? `${short.from_name} → ${short.to_name}` : null,
          };
        })
        .sort(
          (a, b) =>
            (STATUS_ORDER[a.request.status] ?? 9) - (STATUS_ORDER[b.request.status] ?? 9) ||
            a.request.created_at.localeCompare(b.request.created_at),
        );
      return [{ ride, requests: items, pending: items.filter((i) => i.request.status === "pending").length }];
    });

    // Stable order (so a journey doesn't jump after answering): upcoming open journeys soonest first,
    // then everything else (departed, cancelled) most recent first.
    const live = (g: IncomingGroup) => ["open", "full"].includes(g.ride.status) && g.ride.departure_date >= todayInIndia();
    const when = (g: IncomingGroup) => `${g.ride.departure_date} ${g.ride.departure_time}`;
    groups.sort((a, b) =>
      live(a) !== live(b) ? Number(live(b)) - Number(live(a)) : live(a) ? when(a).localeCompare(when(b)) : when(b).localeCompare(when(a)),
    );
    return { ok: true, data: groups };
  } catch (e) {
    return { ok: false, error: friendlyDbError(e as { message?: string; code?: string }) };
  }
}

/** Requests I sent to join other people's journeys, newest first. */
export async function listSentRequests(userId: string): Promise<ActionResult<SentRequest[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("join_requests")
      .select("*")
      .eq("passenger_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    const requests = (data ?? []) as JoinRequestRow[];
    if (requests.length === 0) return { ok: true, data: [] };

    const { data: rideRows, error: rideErr } = await supabase
      .from("rides")
      .select(RIDE_COLUMNS)
      .in("id", [...new Set(requests.map((r) => r.ride_id))]);
    if (rideErr) throw rideErr;
    const rides = new Map((await withStopsAndNames((rideRows ?? []) as unknown as RideRow[])).map((r) => [r.id, r]));

    return {
      ok: true,
      data: requests.flatMap((request) => {
        const ride = rides.get(request.ride_id);
        if (!ride) return [];
        const names = routeNames(ride);
        return [{ request, ride, fromName: names[request.pickup_index] ?? "", toName: names[request.dropoff_index] ?? "" }];
      }),
    };
  } catch (e) {
    return { ok: false, error: friendlyDbError(e as { message?: string; code?: string }) };
  }
}

/** Number of pending requests waiting for me as a publisher (for the header and tabs). */
export async function countPendingIncoming(userId: string): Promise<number> {
  const supabase = await createClient();
  const { data: rides } = await supabase.from("rides").select("id").eq("publisher_id", userId).in("status", ["open", "full"]);
  const ids = ((rides ?? []) as { id: string }[]).map((r) => r.id);
  if (ids.length === 0) return 0;
  const { count } = await supabase
    .from("join_requests")
    .select("id", { count: "exact", head: true })
    .in("ride_id", ids)
    .eq("status", "pending");
  return count ?? 0;
}
