import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/types";
import type { NotificationRow } from "@/types/db";
import { friendlyDbError } from "./errors";

/** The current user's notifications, newest first (Row Level Security limits them to their own). */
export async function listNotifications(
  limit = 20,
  opts: { unreadOnly?: boolean } = {},
): Promise<ActionResult<NotificationRow[]>> {
  const supabase = await createClient();
  let query = supabase
    .from("notifications")
    .select("id, user_id, type, title, body, link, ride_id, is_read, created_at, read_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (opts.unreadOnly) query = query.eq("is_read", false);
  const { data, error } = await query;
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: (data ?? []) as NotificationRow[] };
}

export async function countUnreadNotifications(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);
  return count ?? 0;
}

/** Marks the given notifications (or all) as read. Returns how many changed. */
export async function markNotificationsRead(ids?: string[]): Promise<ActionResult<number>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_notifications_read", { p_ids: ids ?? null });
  if (error) return { ok: false, error: friendlyDbError(error) };
  return { ok: true, data: Number(data) };
}
