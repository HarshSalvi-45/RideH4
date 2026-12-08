"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { cancelParticipation, requestToJoin, respondToRequest, withdrawRequest } from "@/lib/db/rides";
import { refundCancelledSeats } from "@/lib/payments/refunds";
import type { FormState } from "@/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refresh(rideId: string) {
  revalidatePath(`/rides/${rideId}`);
  revalidatePath("/dashboard");
  revalidatePath("/requests");
  revalidatePath("/find");
}

/**
 * Ask to join part of a journey. The database checks the journey is open and upcoming,
 * that it isn't the user's own, that there is no active request already, that the pickup
 * comes before the drop-off, and that seats are free on every stretch. It also works out
 * the estimated share; nothing about money is taken from the browser.
 */
export async function requestToJoinAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const rideId = String(formData.get("rideId") ?? "");
  await requireUser(`/rides/${UUID_RE.test(rideId) ? rideId : ""}`);
  if (!UUID_RE.test(rideId)) return { status: "error", message: "Journey not found." };

  const from = Number(formData.get("from"));
  const to = Number(formData.get("to"));
  const seats = Number(formData.get("seats"));
  const message = String(formData.get("message") ?? "").trim();

  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from)
    return { status: "error", message: "Choose a pickup that comes before your drop-off." };
  if (!Number.isInteger(seats) || seats < 1 || seats > 4) return { status: "error", message: "Choose between 1 and 4 seats." };
  if (message.length > 200)
    return { status: "error", message: "Please shorten your message.", fieldErrors: { message: "Use 200 characters or fewer." } };

  const result = await requestToJoin(rideId, from, to, seats, message || undefined);
  if (!result.ok) return { status: "error", message: result.error };

  refresh(rideId);
  return { status: "success", message: "Request sent. The publisher has been notified." };
}

/** Withdraw my pending request for this journey. */
export async function withdrawFromRideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const rideId = String(formData.get("rideId") ?? "");
  const requestId = String(formData.get("requestId") ?? "");
  if (!UUID_RE.test(rideId) || !UUID_RE.test(requestId)) return { status: "error", message: "Request not found." };
  const result = await withdrawRequest(requestId);
  if (!result.ok) return { status: "error", message: result.error };
  refresh(rideId);
  return { status: "success", message: "Request withdrawn." };
}

/** Give up my confirmed seat on this journey (before it starts). */
export async function cancelSeatAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const rideId = String(formData.get("rideId") ?? "");
  if (!UUID_RE.test(rideId)) return { status: "error", message: "Journey not found." };
  const result = await cancelParticipation(rideId);
  if (!result.ok) return { status: "error", message: result.error };
  const refunded = await refundCancelledSeats(rideId);
  refresh(rideId);
  return {
    status: "success",
    message: refunded ? "Your seat has been cancelled and your payment refunded (test mode)." : "Your seat has been cancelled.",
  };
}

/**
 * Publisher accepts or declines a request (Part 12). Only the request id, the decision and an
 * optional note come from the browser. The database function checks that the current user
 * published this journey, that the request is still pending, and (when accepting) that seats
 * are free on every stretch, while holding a lock on the journey so two accepts can't overbook.
 */
export async function respondToRequestAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/requests");
  const rideId = String(formData.get("rideId") ?? "");
  const requestId = String(formData.get("requestId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim();

  if (!UUID_RE.test(rideId) || !UUID_RE.test(requestId)) return { status: "error", message: "Request not found." };
  if (decision !== "accept" && decision !== "decline") return { status: "error", message: "Choose accept or decline." };
  if (note.length > 200)
    return { status: "error", message: "Please shorten your note.", fieldErrors: { note: "Use 200 characters or fewer." } };

  const result = await respondToRequest(requestId, decision === "accept", note || undefined);
  if (!result.ok) return { status: "error", message: result.error };

  refresh(rideId);
  return {
    status: "success",
    message: decision === "accept" ? "Accepted. The seat is reserved and the passenger has been notified." : "Declined. The passenger has been notified.",
  };
}
