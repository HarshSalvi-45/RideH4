import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";
import type { JoinRequestRow, RideParticipantRow, RideRow, RideWithStops } from "@/types/db";
import { splitEqually } from "@/lib/cost/split";
import { friendlyDbError } from "./errors";
import { RIDE_COLUMNS, routeNames, todayInIndia, withStopsAndNames } from "./rides";

/**
 * Dashboard data for the logged-in user.
 * Every query runs with the user's own session, so Row Level Security decides
 * what comes back: a user can only ever receive their own requests, seats and notifications.
 * The user id is used only to narrow results; it is never trusted to widen them.
 */

const UPCOMING_STATUSES = ["open", "full", "confirmed", "started"] as const;

export type PublishedRide = RideWithStops & { pendingRequests: number; bookedSeats: number };

export type MyRequest = {
  request: JoinRequestRow;
  ride: RideWithStops;
  fromName: string;
  toName: string;
};

export type JourneyItem = {
  role: "publisher" | "passenger";
  ride: RideWithStops;
  fromIndex: number;
  toIndex: number;
  seats: number;
  /** Passenger: agreed share. Publisher: total trip cost. */
  amountPaise: number;
  /** Publisher: confirmed passenger seats. */
  passengers: number;
  participantStatus?: RideParticipantRow["status"];
};

const sortAsc = (a: JourneyItem, b: JourneyItem) =>
  `${a.ride.departure_date} ${a.ride.departure_time}`.localeCompare(`${b.ride.departure_date} ${b.ride.departure_time}`);

async function ridesByIds(ids: string[]): Promise<Map<string, RideWithStops>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("rides").select(RIDE_COLUMNS).in("id", ids);
  if (error) throw error;
  const rides = await withStopsAndNames((data ?? []) as unknown as RideRow[]);
  return new Map(rides.map((r) => [r.id, r]));
}

/** Journeys I publish that haven't happened yet, with request counts. */
export async function getMyPublishedRides(userId: string): Promise<ActionResult<PublishedRide[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("rides")
      .select(RIDE_COLUMNS)
      .eq("publisher_id", userId)
      .gte("departure_date", todayInIndia())
      .order("departure_date")
      .order("departure_time")
      .limit(10);
    if (error) throw error;
    const rides = await withStopsAndNames((data ?? []) as unknown as RideRow[]);
    if (rides.length === 0) return { ok: true, data: [] };

    const { data: reqs, error: reqErr } = await supabase
      .from("join_requests")
      .select("ride_id, status, seats_requested")
      .in("ride_id", rides.map((r) => r.id))
      .in("status", ["pending", "accepted"]);
    if (reqErr) throw reqErr;
    const rows = (reqs ?? []) as Pick<JoinRequestRow, "ride_id" | "status" | "seats_requested">[];

    return {
      ok: true,
      data: rides.map((r) => ({
        ...r,
        pendingRequests: rows.filter((q) => q.ride_id === r.id && q.status === "pending").length,
        bookedSeats: rows
          .filter((q) => q.ride_id === r.id && q.status === "accepted")
          .reduce((sum, q) => sum + q.seats_requested, 0),
      })),
    };
  } catch (e) {
    return { ok: false, error: friendlyDbError(e as { message?: string; code?: string }) };
  }
}

/** My most recent requests to join other people's journeys. */
export async function getMyJoinRequests(userId: string): Promise<ActionResult<MyRequest[]>> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("join_requests")
      .select("*")
      .eq("passenger_id", userId)
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) throw error;
    const requests = (data ?? []) as JoinRequestRow[];
    const rides = await ridesByIds([...new Set(requests.map((q) => q.ride_id))]);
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

/** Journeys where I am the publisher or a confirmed passenger. */
async function myJourneys(userId: string): Promise<JourneyItem[]> {
  const supabase = await createClient();

  const [{ data: published, error: pubErr }, { data: parts, error: partErr }] = await Promise.all([
    supabase.from("rides").select(RIDE_COLUMNS).eq("publisher_id", userId).limit(100),
    supabase.from("ride_participants").select("*").eq("passenger_id", userId).limit(100),
  ]);
  if (pubErr) throw pubErr;
  if (partErr) throw partErr;

  const pubRides = await withStopsAndNames((published ?? []) as unknown as RideRow[]);
  const participants = (parts ?? []) as RideParticipantRow[];
  const passengerRides = await ridesByIds([...new Set(participants.map((p) => p.ride_id))]);

  // Confirmed passenger seats on my own journeys
  const pubIds = pubRides.map((r) => r.id);
  let confirmed: Pick<RideParticipantRow, "ride_id" | "seats">[] = [];
  if (pubIds.length) {
    const { data, error } = await supabase
      .from("ride_participants")
      .select("ride_id, seats")
      .in("ride_id", pubIds)
      .eq("status", "confirmed");
    if (error) throw error;
    confirmed = (data ?? []) as typeof confirmed;
  }

  const asPublisher: JourneyItem[] = pubRides.map((ride) => ({
    role: "publisher",
    ride,
    fromIndex: 0,
    toIndex: ride.stops.length + 1,
    seats: ride.total_seats,
    amountPaise: ride.estimated_total_cost_paise,
    passengers: confirmed.filter((c) => c.ride_id === ride.id).reduce((s, c) => s + c.seats, 0),
  }));
  const asPassenger: JourneyItem[] = participants.flatMap((p) => {
    const ride = passengerRides.get(p.ride_id);
    if (!ride) return [];
    return [
      {
        role: "passenger" as const,
        ride,
        fromIndex: p.pickup_index,
        toIndex: p.dropoff_index,
        seats: p.seats,
        amountPaise: p.agreed_contribution_paise,
        passengers: 0,
        participantStatus: p.status,
      },
    ];
  });
  return [...asPublisher, ...asPassenger];
}

/** Coming up: my journeys (either role) from today onwards that are still going ahead. */
export async function getMyUpcomingJourneys(userId: string): Promise<ActionResult<JourneyItem[]>> {
  try {
    const today = todayInIndia();
    const items = (await myJourneys(userId)).filter(
      (j) =>
        j.ride.departure_date >= today &&
        (UPCOMING_STATUSES as readonly string[]).includes(j.ride.status) &&
        (j.role === "publisher" || j.participantStatus === "confirmed"),
    );
    return { ok: true, data: items.sort(sortAsc).slice(0, 6) };
  } catch (e) {
    return { ok: false, error: friendlyDbError(e as { message?: string; code?: string }) };
  }
}

/** Past, completed or cancelled journeys I published or had a seat on. */
export async function getMyRideHistory(userId: string, limit = 8): Promise<ActionResult<JourneyItem[]>> {
  try {
    const today = todayInIndia();
    const items = (await myJourneys(userId)).filter(
      (j) =>
        j.ride.departure_date < today ||
        ["completed", "cancelled", "expired"].includes(j.ride.status) ||
        j.participantStatus === "cancelled",
    );
    return { ok: true, data: items.sort((a, b) => sortAsc(b, a)).slice(0, limit) };
  } catch (e) {
    return { ok: false, error: friendlyDbError(e as { message?: string; code?: string }) };
  }
}

export type HistoryItem = JourneyItem & {
  /** Estimated contribution for this user: the passenger's agreed share, or the publisher's equal share. */
  myContributionPaise: number;
  /** Plain-language participation status. */
  participation: string;
  /** Whether this counts as completed / cancelled for the history filters. */
  isCompleted: boolean;
  isCancelled: boolean;
};

/**
 * Full ride history (Part 16): every journey I published or had a seat on, newest first.
 * Read with my own session, so Row Level Security limits it to my own records.
 */
export async function getMyFullHistory(userId: string): Promise<ActionResult<HistoryItem[]>> {
  try {
    const items = await myJourneys(userId);
    return {
      ok: true,
      data: items
        .map((j): HistoryItem => {
          const rideCancelled = j.ride.status === "cancelled";
          const seatCancelled = j.participantStatus === "cancelled";
          const completed = j.ride.status === "completed";
          let participation: string;
          if (j.role === "publisher") {
            participation = rideCancelled ? "You cancelled this journey" : completed ? "You drove this journey" : "You're the publisher";
          } else if (rideCancelled) {
            participation = "Journey cancelled by the publisher";
          } else if (seatCancelled) {
            participation = "You gave up your seat";
          } else {
            participation = completed ? "You travelled on this journey" : "Seat confirmed";
          }
          const split = splitEqually(j.ride.estimated_total_cost_paise, 1 + j.passengers);
          const myContributionPaise =
            j.role === "passenger" ? j.amountPaise : split.ok ? split.split.publisherPaise : j.ride.estimated_total_cost_paise;
          return {
            ...j,
            myContributionPaise,
            participation,
            isCompleted: completed && !seatCancelled,
            isCancelled: rideCancelled || seatCancelled,
          };
        })
        .sort((a, b) => sortAsc(b, a)),
    };
  } catch (e) {
    return { ok: false, error: friendlyDbError(e as { message?: string; code?: string }) };
  }
}
