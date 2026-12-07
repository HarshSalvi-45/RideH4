"use server";

import { requireUser } from "@/lib/auth/session";
import { friendlyDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Result = { ok: true } | { ok: false; error: string };

/** Send the driver's current position. The database checks that the caller drives this journey. */
export async function shareLocationAction(rideId: string, lat: number, lng: number, accuracy: number | null): Promise<Result> {
  await requireUser("/dashboard");
  if (!UUID_RE.test(rideId) || !Number.isFinite(lat) || !Number.isFinite(lng)) return { ok: false, error: "That location is not valid." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("share_ride_location", {
    p_ride: rideId,
    p_lat: lat,
    p_lng: lng,
    p_accuracy: accuracy !== null && Number.isFinite(accuracy) ? accuracy : null,
  });
  return error ? { ok: false, error: friendlyDbError(error) } : { ok: true };
}

/** Stop sharing: the stored position is deleted. */
export async function stopLocationAction(rideId: string): Promise<Result> {
  await requireUser("/dashboard");
  if (!UUID_RE.test(rideId)) return { ok: false, error: "Journey not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("stop_ride_location", { p_ride: rideId });
  return error ? { ok: false, error: friendlyDbError(error) } : { ok: true };
}
