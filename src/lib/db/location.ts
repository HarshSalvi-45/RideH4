import "server-only";
import { createClient } from "@/lib/supabase/server";

export type RideLocation = { lat: number; lng: number; accuracy_m: number | null; started_at: string; updated_at: string };

/** Latest shared position of a journey, if the caller may see it (Row Level Security decides). */
export async function getRideLocation(rideId: string): Promise<RideLocation | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("ride_locations")
      .select("lat, lng, accuracy_m, started_at, updated_at")
      .eq("ride_id", rideId)
      .maybeSingle();
    if (error || !data) return null;
    return data as RideLocation;
  } catch {
    return null;
  }
}
