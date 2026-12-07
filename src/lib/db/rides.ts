import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";
import type {
  JoinRequestRow,
  PublishRideInput,
  RideRow,
  RideStopRow,
  RideWithStops,
  SegmentSeats,
  UpdateRideInput,
} from "@/types/db";
import { friendlyDbError } from "./errors";

/**
 * Server-side access to journeys, stops and requests.
 * Runs as the logged-in user (or as a visitor), so Row Level Security applies.
 * Every change goes through a database function that checks permissions itself.
 * The service-role key is never used here.
 */

export const RIDE_COLUMNS =
  "id, publisher_id, origin, destination, departure_date, departure_time, vehicle_category, total_seats, " +
  "available_seats, total_distance_km, estimated_total_cost_paise, status, description, cancel_reason, created_at, updated_at";
const STOP_COLUMNS = "id, ride_id, stop_order, place_name, km_from_origin, planned_time";

export async function withStopsAndNames(rides: RideRow[]): Promise<RideWithStops[]> {
  if (rides.length === 0) return [];
  const supabase = await createClient();
  const ids = rides.map((r) => r.id);
  const publisherIds = [...new Set(rides.map((r) => r.publisher_id))];
  const [{ data: stops }, { data: names }] = await Promise.all([
    supabase.from("ride_stops").select(STOP_COLUMNS).in("ride_id", ids).order("stop_order"),
    supabase.from("public_profiles").select("id, display_name").in("id", publisherIds),
  ]);
  const nameById = new Map<string, string>(
    ((names ?? []) as { id: string; display_name: string }[]).map((n) => [n.id, n.display_name]),
  );
  return rides.map((r) => ({
    ...r,
    total_distance_km: Number(r.total_distance_km),
    stops: ((stops ?? []) as RideStopRow[])
      .filter((s) => s.ride_id === r.id)
      .map((s) => ({ ...s, km_from_origin: Number(s.km_from_origin) })),
    publisher_name: nameById.get(r.publisher_id) ?? "A member",
  }));
}

/** Today's date in India as YYYY-MM-DD. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** All place names on a route in order: origin, stops, destination. Index = route position. */
export function routeNames(ride: Pick<RideWithStops, "origin" | "destination" | "stops">): string[] {
  return [ride.origin, ...ride.stops.map((s) => s.place_name), ride.destination];
}

/** Upcoming open or full journeys, soonest first. */
export async function listUpcomingRides(limit = 50): Promise<ActionResult<RideWithStops[]>> {
  const supabase = await createClient();
  const today = todayInIndia();
  const { data, error } = await supabase
    .from("rides")
    .select(RIDE_COLUMNS)
    .in("status", ["open", "full"])
    .gte("departure_date", today)
    .order("departure_date")
    .order("departure_time")
    .limit(limit);
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: await withStopsAndNames((data ?? []) as unknown as RideRow[]) };
}

/** One journey with stops, if the current user may see it. */
export async function getRide(id: string): Promise<ActionResult<RideWithStops | null>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("rides").select(RIDE_COLUMNS).eq("id", id).maybeSingle();
  if (error) return { ok: false, error: friendlyDbError(error) };
  if (!data) return { ok: true, data: null };
  const [ride] = await withStopsAndNames([data as unknown as RideRow]);
  return { ok: true, data: ride ?? null };
}

/** Free and booked seats on each stretch of a journey. */
export async function getSegmentSeats(rideId: string): Promise<ActionResult<SegmentSeats[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ride_segment_seats", { p_ride: rideId });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: ((data ?? []) as SegmentSeats[]).map((s) => ({ ...s, km: Number(s.km) })) };
}

export type SeatSummary = {
  total_seats: number;
  /** Confirmed seats on the busiest stretch. */
  occupied_seats: number;
  /** Seats free on every stretch. */
  remaining_seats: number;
  most_free_on_a_stretch: number;
  confirmed_passengers: number;
};

/** Seat numbers for the journey page (database function ride_seat_summary, Part 13). */
export async function getSeatSummary(rideId: string): Promise<SeatSummary | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ride_seat_summary", { p_ride: rideId });
  if (error || !data || (data as SeatSummary[]).length === 0) return null;
  return (data as SeatSummary[])[0] ?? null;
}

export type CostSplitRow = {
  total_cost_paise: number;
  confirmed_passenger_seats: number;
  /** Publisher + confirmed passenger seats. */
  confirmed_participants: number;
  /** Equal share rounded down to the paise; null if there is nobody to share with. */
  per_participant_paise: number | null;
  remainder_paise: number;
  publisher_paise: number;
};

/** Equal cost split from live bookings (database function ride_cost_split, Part 14). */
export async function getCostSplit(rideId: string): Promise<CostSplitRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ride_cost_split", { p_ride: rideId });
  if (error || !data || (data as CostSplitRow[]).length === 0) return null;
  const row = (data as CostSplitRow[])[0];
  return row ? { ...row, total_cost_paise: Number(row.total_cost_paise) } : null;
}

/** Estimated share in paise, calculated by the database. */
export async function estimateContribution(
  rideId: string,
  pickup: number,
  dropoff: number,
  seats = 1,
): Promise<ActionResult<number>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("estimate_contribution", {
    p_ride: rideId,
    p_pickup: pickup,
    p_dropoff: dropoff,
    p_seats: seats,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: Number(data) };
}

/** Publish a journey. Returns the new ride id. */
export async function publishRide(input: PublishRideInput): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("publish_ride", {
    p_origin: input.origin,
    p_destination: input.destination,
    p_departure_date: input.departureDate,
    p_departure_time: input.departureTime,
    p_vehicle_category: input.vehicleCategory,
    p_total_seats: input.totalSeats,
    p_total_distance_km: input.totalDistanceKm,
    p_estimated_cost_paise: input.estimatedCostPaise,
    p_description: input.description ?? null,
    p_stops: input.stops.map((s) => ({
      place_name: s.placeName,
      km_from_origin: s.kmFromOrigin,
      planned_time: s.plannedTime ?? null,
    })),
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: String(data) };
}

/** Publisher changes date, time, vehicle, seats, cost or description (database checks the rules). */
export async function updateRide(rideId: string, input: UpdateRideInput): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_ride", {
    p_ride: rideId,
    p_departure_date: input.departureDate,
    p_departure_time: input.departureTime,
    p_vehicle_category: input.vehicleCategory,
    p_total_seats: input.totalSeats,
    p_estimated_cost_paise: input.estimatedCostPaise,
    p_description: input.description ?? null,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}

/** Ask to join part of a journey. Returns the request id. */
export async function requestToJoin(
  rideId: string,
  pickup: number,
  dropoff: number,
  seats: number,
  message?: string,
): Promise<ActionResult<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_to_join", {
    p_ride: rideId,
    p_pickup: pickup,
    p_dropoff: dropoff,
    p_seats: seats,
    p_message: message ?? null,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: String(data) };
}

/** Publisher accepts or declines a request. */
export async function respondToRequest(requestId: string, accept: boolean, note?: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_join_request", {
    p_request: requestId,
    p_accept: accept,
    p_note: note ?? null,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}

export async function withdrawRequest(requestId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_join_request", { p_request: requestId });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}

export async function cancelParticipation(rideId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_participation", { p_ride: rideId });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}

/** Publisher status actions (Part 15). The database checks the caller and the allowed transitions. */
export async function changeRideStatus(rideId: string, action: "confirm" | "reopen" | "complete"): Promise<ActionResult> {
  const supabase = await createClient();
  const fn = action === "confirm" ? "confirm_ride" : action === "reopen" ? "reopen_ride" : "complete_ride";
  const { error } = await supabase.rpc(fn, { p_ride: rideId });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}

export async function cancelRide(rideId: string, reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_ride", { p_ride: rideId, p_reason: reason });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}

/** Requests the current user can see for a journey (publisher: all; passenger: their own). */
export async function listRequestsForRide(rideId: string): Promise<ActionResult<JoinRequestRow[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("join_requests")
    .select("*")
    .eq("ride_id", rideId)
    .order("created_at", { ascending: false });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: (data ?? []) as JoinRequestRow[] };
}

/* ---------------------------- Journey page helpers ---------------------------- */

export type PublisherSummary = {
  display_name: string;
  member_since: string;
  journeys_published: number;
  journeys_completed: number;
  passengers_carried: number;
};

/** Public facts about a publisher (no contact details). */
export async function getPublisherSummary(userId: string): Promise<PublisherSummary | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("publisher_summary", { p_user: userId });
  const row = Array.isArray(data) ? data[0] : null;
  return row ? (row as PublisherSummary) : null;
}

/** My latest request for this journey, if any (Row Level Security limits it to my own). */
export async function getMyRequestForRide(rideId: string, userId: string): Promise<JoinRequestRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("join_requests")
    .select("*")
    .eq("ride_id", rideId)
    .eq("passenger_id", userId)
    .order("created_at", { ascending: false })
    .limit(1);
  return ((data ?? [])[0] as JoinRequestRow | undefined) ?? null;
}

/** My confirmed seat on this journey, if any. */
export async function getMyParticipation(
  rideId: string,
  userId: string,
): Promise<{ id: string; pickup_index: number; dropoff_index: number; seats: number; agreed_contribution_paise: number } | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ride_participants")
    .select("id, pickup_index, dropoff_index, seats, agreed_contribution_paise")
    .eq("ride_id", rideId)
    .eq("passenger_id", userId)
    .eq("status", "confirmed")
    .maybeSingle();
  return (data as { id: string; pickup_index: number; dropoff_index: number; seats: number; agreed_contribution_paise: number } | null) ?? null;
}
