import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Profile } from "@/types";
import type { JoinRequestStatus, RideStatus } from "@/types/db";
import { friendlyDbError } from "./errors";

/**
 * Administrator reads (Part 17). Every query runs as the signed-in user, so the database decides:
 * admin_* functions raise "Administrators only." for anyone else, and the "Admins can read all …"
 * Row Level Security policies are the only reason an admin sees other people's records.
 * Callers must also use requireAdmin() first so members never reach these screens.
 */

export type AdminStats = {
  total_users: number;
  active_users: number;
  suspended_users: number;
  administrators: number;
  total_journeys: number;
  published_journeys: number;
  full_journeys: number;
  confirmed_journeys: number;
  completed_journeys: number;
  cancelled_journeys: number;
  pending_requests: number;
  accepted_requests: number;
  rejected_requests: number;
  journeys_last_7_days: number;
  requests_last_7_days: number;
  admin_actions_last_7_days: number;
};

export type ActivityItem = { happened_at: string; kind: string; summary: string; ride_id: string | null };

export type AdminJourney = {
  id: string;
  origin: string;
  destination: string;
  departure_date: string;
  departure_time: string;
  status: RideStatus;
  description: string | null;
  cancel_reason: string | null;
  total_seats: number;
  available_seats: number;
  created_at: string;
  publisher: string;
  publisherSuspended: boolean;
};

export type AdminRequest = {
  id: string;
  ride_id: string;
  status: JoinRequestStatus;
  seats_requested: number;
  message: string | null;
  response_note: string | null;
  created_at: string;
  passenger: string;
  route: string;
};

export type AdminLogEntry = {
  id: string;
  action: string;
  target_type: "user" | "journey" | "request";
  target_id: string;
  summary: string;
  reason: string;
  created_at: string;
  admin: string;
};

const ok = <T,>(data: T): ActionResult<T> => ({ ok: true, data });

export async function getAdminStats(): Promise<ActionResult<AdminStats>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_stats");
  if (error) return { ok: false, error: friendlyDbError(error) };
  const row = (Array.isArray(data) ? data[0] : data) as AdminStats | undefined;
  if (!row) return { ok: false, error: "No numbers were returned." };
  return ok(row);
}

export async function getAdminActivity(limit = 30): Promise<ActionResult<ActivityItem[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_recent_activity", { p_limit: limit });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return ok((data ?? []) as ActivityItem[]);
}

async function nameMap(ids: string[]) {
  const supabase = await createClient();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map<string, Pick<Profile, "full_name" | "status">>();
  const { data } = await supabase.from("profiles").select("id, full_name, status").in("id", unique);
  return new Map((data ?? []).map((p) => [p.id as string, p as Pick<Profile, "full_name" | "status">]));
}

export async function listAdminUsers(search = ""): Promise<ActionResult<Profile[]>> {
  const supabase = await createClient();
  let q = supabase
    .from("profiles")
    .select("id, full_name, email, mobile, role, status, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const term = search.trim().replace(/[%_,()]/g, "");
  if (term) q = q.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
  const { data, error } = await q;
  if (error) return { ok: false, error: friendlyDbError(error) };
  return ok((data ?? []) as Profile[]);
}

export async function listAdminJourneys(status?: RideStatus): Promise<ActionResult<AdminJourney[]>> {
  const supabase = await createClient();
  let q = supabase
    .from("rides")
    .select("id, origin, destination, departure_date, departure_time, status, description, cancel_reason, total_seats, available_seats, created_at, publisher_id")
    .order("departure_date", { ascending: false })
    .order("departure_time", { ascending: false })
    .limit(200);
  if (status) q = q.eq("status", status);
  const { data, error } = await q;
  if (error) return { ok: false, error: friendlyDbError(error) };
  const rows = data ?? [];
  const names = await nameMap(rows.map((r) => r.publisher_id as string));
  return ok(
    rows.map((r) => {
      const p = names.get(r.publisher_id as string);
      return { ...(r as Omit<AdminJourney, "publisher" | "publisherSuspended">), publisher: p?.full_name ?? "Unknown", publisherSuspended: p?.status === "suspended" };
    }),
  );
}

export async function listAdminRequests(status?: JoinRequestStatus): Promise<ActionResult<AdminRequest[]>> {
  const supabase = await createClient();
  let q = supabase
    .from("join_requests")
    .select("id, ride_id, status, seats_requested, message, response_note, created_at, passenger_id, rides(origin, destination, departure_date)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (status) q = q.eq("status", status);
  const { data, error } = await q;
  if (error) return { ok: false, error: friendlyDbError(error) };
  const rows = (data ?? []) as unknown as (Omit<AdminRequest, "passenger" | "route"> & {
    passenger_id: string;
    rides: { origin: string; destination: string; departure_date: string } | null;
  })[];
  const names = await nameMap(rows.map((r) => r.passenger_id));
  return ok(
    rows.map(({ rides, passenger_id, ...r }) => ({
      ...r,
      passenger: names.get(passenger_id)?.full_name ?? "Unknown",
      route: rides ? `${rides.origin} → ${rides.destination}` : "Journey",
    })),
  );
}

export async function listAdminLog(): Promise<ActionResult<AdminLogEntry[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("admin_actions")
    .select("id, action, target_type, target_id, summary, reason, created_at, admin_id")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return { ok: false, error: friendlyDbError(error) };
  const rows = data ?? [];
  const names = await nameMap(rows.map((r) => r.admin_id as string));
  return ok(rows.map(({ admin_id, ...r }) => ({ ...(r as Omit<AdminLogEntry, "admin">), admin: names.get(admin_id as string)?.full_name ?? "Administrator" })));
}

export type ModerationKind = "suspend" | "reactivate" | "remove_journey" | "clear_description" | "clear_message";

/** Runs one moderation function. The database checks the administrator again and logs the action. */
export async function runModeration(kind: ModerationKind, targetId: string, reason: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } =
    kind === "suspend" || kind === "reactivate"
      ? await supabase.rpc("admin_set_user_status", { p_user: targetId, p_suspend: kind === "suspend", p_reason: reason })
      : kind === "remove_journey"
        ? await supabase.rpc("admin_remove_ride", { p_ride: targetId, p_reason: reason })
        : kind === "clear_description"
          ? await supabase.rpc("admin_clear_ride_description", { p_ride: targetId, p_reason: reason })
          : await supabase.rpc("admin_clear_request_message", { p_request: targetId, p_reason: reason });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: undefined };
}
