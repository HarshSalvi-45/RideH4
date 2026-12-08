"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { friendlyDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Driver enters the passenger's 4-digit ride OTP. The database checks it and counts wrong tries. */
export async function verifyBoardingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const rideId = String(formData.get("rideId") ?? "");
  const participantId = String(formData.get("participantId") ?? "");
  const code = String(formData.get("code") ?? "").trim();
  if (!UUID_RE.test(rideId) || !UUID_RE.test(participantId)) return { status: "error", message: "Passenger not found." };
  if (!/^[0-9]{4}$/.test(code)) return { status: "error", message: "Enter the 4-digit code.", fieldErrors: { code: "Enter 4 digits." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_boarding_code", { p_participant: participantId, p_code: code });
  if (error) return { status: "error", message: friendlyDbError(error) };
  if (data !== true) return { status: "error", message: "Wrong code. Ask the passenger to read it again.", fieldErrors: { code: "Wrong code." } };
  revalidatePath(`/rides/${rideId}`);
  return { status: "success", message: "Code correct. Passenger is on board." };
}

/** Rate someone I travelled with on a completed journey. */
export async function rateMemberAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/history");
  const rideId = String(formData.get("rideId") ?? "");
  const rateeId = String(formData.get("rateeId") ?? "");
  const stars = Number(formData.get("stars"));
  const comment = String(formData.get("comment") ?? "").trim();
  if (!UUID_RE.test(rideId) || !UUID_RE.test(rateeId)) return { status: "error", message: "Journey not found." };
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { status: "error", message: "Choose 1 to 5 stars.", fieldErrors: { stars: "Choose 1 to 5 stars." } };
  if (comment.length > 300) return { status: "error", message: "Please shorten your review.", fieldErrors: { comment: "Use 300 characters or fewer." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rate_member", { p_ride: rideId, p_ratee: rateeId, p_stars: stars, p_comment: comment || null });
  if (error) return { status: "error", message: friendlyDbError(error) };
  revalidatePath(`/rides/${rideId}`);
  return { status: "success", message: "Thanks! Your rating was saved." };
}
