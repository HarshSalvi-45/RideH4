import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Expire old requests and journeys (pg_cron also does this every 15 minutes). Best effort. */
export async function expireStale(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.rpc("expire_stale_journeys");
  } catch {
    /* ignore */
  }
}

/** The passenger's own ride OTP for this journey, while it is active. */
export async function getMyBoardingCode(rideId: string): Promise<{ code: string; boarded_at: string | null } | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_boarding_code", { p_ride: rideId });
  const row = (data as { code: string; boarded_at: string | null }[] | null)?.[0];
  return row ?? null;
}

/** Driver view: which passengers have boarded (never the codes). */
export async function getBoardingStatus(rideId: string): Promise<Record<string, { boarded_at: string | null; locked: boolean }>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("ride_boarding_status", { p_ride: rideId });
  return Object.fromEntries(
    ((data ?? []) as { participant_id: string; boarded_at: string | null; locked: boolean }[]).map((r) => [
      r.participant_id,
      { boarded_at: r.boarded_at, locked: r.locked },
    ]),
  );
}

export type RatingSummary = { average: number | null; ratings: number };

export async function getRatingSummary(userId: string): Promise<RatingSummary> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("member_rating_summary", { p_user: userId });
    const row = (data as { average: number | null; ratings: number }[] | null)?.[0];
    return { average: row?.average !== null && row?.average !== undefined ? Number(row.average) : null, ratings: row?.ratings ?? 0 };
  } catch {
    return { average: null, ratings: 0 };
  }
}

/** Ratings I have given on this journey, keyed by the person rated. */
export async function getMyRatings(rideId: string, userId: string): Promise<Record<string, { stars: number; comment: string | null }>> {
  const supabase = await createClient();
  const { data } = await supabase.from("ride_ratings").select("ratee_id, stars, comment").eq("ride_id", rideId).eq("rater_id", userId);
  return Object.fromEntries(((data ?? []) as { ratee_id: string; stars: number; comment: string | null }[]).map((r) => [r.ratee_id, r]));
}

/** Latest written reviews about a member. */
export async function getRecentReviews(userId: string, limit = 3): Promise<{ stars: number; comment: string; created_at: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ride_ratings")
    .select("stars, comment, created_at")
    .eq("ratee_id", userId)
    .not("comment", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as { stars: number; comment: string; created_at: string }[];
}
