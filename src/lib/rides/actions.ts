"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { savePlaces } from "@/lib/db/places";
import { refundCancelledSeats } from "@/lib/payments/refunds";
import { cancelRide, changeRideStatus, publishRide, updateRide } from "@/lib/db/rides";
import type { FormState } from "@/types";
import type { VehicleCategory } from "@/types/db";
import {
  MAX_DESCRIPTION,
  nowInIndia,
  rupeesToPaise,
  toPublishInput,
  validateCost,
  validateDraft,
  validateSchedule,
  type PublishDraft,
} from "./validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseCoords(raw: unknown): Record<string, { lat: number; lng: number }> {
  const out: Record<string, { lat: number; lng: number }> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 12)) {
    const lat = Number((v as { lat?: unknown })?.lat);
    const lng = Number((v as { lng?: unknown })?.lng);
    if (k.length <= 80 && Number.isFinite(lat) && Number.isFinite(lng)) out[k] = { lat, lng };
  }
  return out;
}

function parseDraft(raw: unknown): PublishDraft | null {
  if (typeof raw !== "string" || raw.length > 10_000) return null;
  try {
    const d = JSON.parse(raw) as Partial<PublishDraft>;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    return {
      origin: str(d.origin),
      destination: str(d.destination),
      stops: Array.isArray(d.stops) ? d.stops.slice(0, 10).map(str) : [],
      segmentKm: Array.isArray(d.segmentKm) ? d.segmentKm.slice(0, 11).map(str) : [],
      date: str(d.date),
      time: str(d.time),
      vehicle: d.vehicle === "suv" ? "suv" : d.vehicle === "car" ? "car" : ("" as VehicleCategory),
      seats: Number(d.seats),
      costRupees: str(d.costRupees),
      description: str(d.description),
      coords: parseCoords(d.coords),
    };
  } catch {
    return null;
  }
}

/** Publish a journey. Validated here again, then by the database. */
export async function publishRideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/publish");
  const draft = parseDraft(formData.get("draft"));
  if (!draft) return { status: "error", message: "Something went wrong with the form. Please go back and check your details." };

  const errors = validateDraft(draft, nowInIndia());
  if (Object.keys(errors).length) {
    return { status: "error", message: "Some details need fixing. Use Back to correct them.", fieldErrors: errors };
  }

  const result = await publishRide(toPublishInput(draft));
  if (!result.ok) return { status: "error", message: result.error };

  // Map locations are optional extras: a failure here never blocks publishing
  if (draft.coords && Object.keys(draft.coords).length) {
    await savePlaces(draft.coords, [draft.origin, ...draft.stops, draft.destination]).catch(() => undefined);
  }

  revalidatePath("/dashboard");
  redirect(`/rides/${result.data}?published=1`);
}

/** Change date, time, vehicle, seats, cost or description of my journey. */
export async function updateRideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const rideId = String(formData.get("rideId") ?? "");
  if (!UUID_RE.test(rideId)) return { status: "error", message: "Journey not found." };

  const input = {
    date: String(formData.get("date") ?? ""),
    time: String(formData.get("time") ?? ""),
    vehicle: (formData.get("vehicle") === "suv" ? "suv" : "car") as VehicleCategory,
    seats: Number(formData.get("seats")),
    costRupees: String(formData.get("costRupees") ?? ""),
    description: String(formData.get("description") ?? "").slice(0, MAX_DESCRIPTION + 1),
  };
  const routeKm = Number(formData.get("routeKm"));
  const minSeats = Math.max(1, Number(formData.get("minSeats")) || 1);
  const errors = { ...validateSchedule(input, nowInIndia(), minSeats), ...validateCost(input, routeKm) };
  if (Object.keys(errors).length) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors: errors };

  const result = await updateRide(rideId, {
    departureDate: input.date,
    departureTime: input.time,
    vehicleCategory: input.vehicle,
    totalSeats: input.seats,
    estimatedCostPaise: rupeesToPaise(input.costRupees),
    description: input.description.trim() || undefined,
  });
  if (!result.ok) return { status: "error", message: result.error };

  revalidatePath("/dashboard");
  revalidatePath(`/rides/${rideId}`);
  redirect(`/rides/${rideId}?updated=1`);
}

/** Cancel my journey with a reason. Everyone involved is notified by the database. */
export async function cancelRideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const rideId = String(formData.get("rideId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!UUID_RE.test(rideId)) return { status: "error", message: "Journey not found." };
  if (reason.length < 3) return { status: "error", message: "Please give a short reason.", fieldErrors: { reason: "Give a short reason (at least 3 characters)." } };
  if (reason.length > 200) return { status: "error", message: "Please shorten the reason.", fieldErrors: { reason: "Use 200 characters or fewer." } };

  const result = await cancelRide(rideId, reason);
  if (!result.ok) return { status: "error", message: result.error };
  await refundCancelledSeats(rideId); // test-mode refunds for passengers who had paid

  revalidatePath("/dashboard");
  revalidatePath(`/rides/${rideId}`);
  redirect(`/rides/${rideId}?cancelled=1`);
}

/**
 * Publisher status actions (Part 15): confirm, reopen or mark completed. Only the ride id and the
 * action come from the browser; the database function checks that the caller is the publisher
 * and the trigger rides_status_guard refuses any transition that isn't allowed.
 */
export async function changeRideStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const rideId = String(formData.get("rideId") ?? "");
  const action = String(formData.get("action") ?? "");
  if (!UUID_RE.test(rideId)) return { status: "error", message: "Journey not found." };
  if (action !== "confirm" && action !== "reopen" && action !== "complete") {
    return { status: "error", message: "That status change isn't available." };
  }

  const result = await changeRideStatus(rideId, action);
  if (!result.ok) return { status: "error", message: result.error };

  for (const path of [`/rides/${rideId}`, "/dashboard", "/requests", "/history", "/find"]) revalidatePath(path);
  return {
    status: "success",
    message:
      action === "confirm"
        ? "Journey confirmed. Your passengers have been told, and no new requests will come in."
        : action === "reopen"
          ? "Journey reopened. Passengers on your route can ask to join again."
          : "Journey marked as completed. It's now in everyone's ride history.",
  };
}
