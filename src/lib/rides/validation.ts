/**
 * Publish / edit journey validation, shared by the browser (instant feedback)
 * and the server action (the real check). The database checks everything a third time.
 */
import type { PublishRideInput, VehicleCategory } from "@/types/db";

export type FieldErrors = Record<string, string>;

export const MAX_STOPS = 6;
export const MAX_SEATS = 6;
export const MAX_DAYS_AHEAD = 90;
export const SUGGESTED_RUPEES_PER_KM = 10;
export const MAX_RUPEES_PER_KM = 15;
export const MAX_DESCRIPTION = 500;

export type PublishDraft = {
  origin: string;
  destination: string;
  stops: string[];
  /** One distance per stretch (stops.length + 1), as typed, in km. */
  segmentKm: string[];
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  vehicle: VehicleCategory;
  seats: number;
  costRupees: string;
  description: string;
  /** Map locations the publisher picked, keyed by lower-case place name (optional). */
  coords?: Record<string, { lat: number; lng: number }>;
};

/** Current date and time in India: { date: "2026-12-06", time: "13:55" }. */
export function nowInIndia(now: Date = new Date()): { date: string; time: string } {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
  return { date, time };
}

export function addDays(yyyyMmDd: string, days: number): string {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function routeOf(d: Pick<PublishDraft, "origin" | "destination" | "stops">): string[] {
  return [d.origin, ...d.stops, d.destination].map((s) => s.trim().replace(/\s+/g, " "));
}

const KM_RE = /^\d{1,4}(\.\d)?$/;
const RUPEES_RE = /^\d{1,6}(\.\d{1,2})?$/;
const PLACE_RE = /^[A-Za-zÀ-ɏऀ-ॿ][A-Za-zÀ-ɏऀ-ॿ0-9 .'()-]*$/;

function validatePlace(name: string, label: string): string | undefined {
  const v = name.trim();
  if (!v) return `Enter the ${label}.`;
  if (v.length < 2) return "Use at least 2 characters.";
  if (v.length > 80) return "Use 80 characters or fewer.";
  if (!PLACE_RE.test(v)) return "Use letters, numbers, spaces and . ' ( ) - only.";
}

/** Total of the stretch distances (NaN if any is invalid). */
export function totalKm(segmentKm: string[]): number {
  return segmentKm.reduce((sum, k) => sum + (KM_RE.test(k.trim()) ? Number(k) : Number.NaN), 0);
}

export function validateRoute(d: PublishDraft): FieldErrors {
  const e: FieldErrors = {};
  const o = validatePlace(d.origin, "starting location");
  if (o) e.origin = o;
  const de = validatePlace(d.destination, "final destination");
  if (de) e.destination = de;
  if (d.stops.length > MAX_STOPS) e.route = `Add at most ${MAX_STOPS} stops.`;
  d.stops.forEach((s, i) => {
    const err = validatePlace(s, "stop name");
    if (err) e[`stop-${i}`] = err;
  });

  // No place twice (case-insensitive)
  const names = routeOf(d).map((n) => n.toLowerCase());
  names.forEach((n, i) => {
    if (!n) return;
    if (names.indexOf(n) !== i) {
      const key = i === names.length - 1 ? "destination" : `stop-${i - 1}`;
      if (!e[key]) e[key] = i === names.length - 1 ? "The destination must be different from the start and the stops." : "This place is already on the route.";
    }
  });

  // Distances
  const stretches = d.stops.length + 1;
  for (let i = 0; i < stretches; i++) {
    const k = (d.segmentKm[i] ?? "").trim();
    if (!k) e[`km-${i}`] = "Enter the distance.";
    else if (!KM_RE.test(k) || Number(k) <= 0) e[`km-${i}`] = "Enter a distance in km, like 112.";
  }
  const total = totalKm(d.segmentKm.slice(0, stretches));
  if (Number.isFinite(total) && total > 2000) e.route = "The whole route must be 2,000 km or less.";
  return e;
}

export function validateSchedule(
  d: Pick<PublishDraft, "date" | "time" | "seats" | "vehicle">,
  now = nowInIndia(),
  minSeats = 1,
): FieldErrors {
  const e: FieldErrors = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) e.date = "Choose a departure date.";
  else if (d.date < now.date) e.date = "Choose today or a later date.";
  else if (d.date > addDays(now.date, MAX_DAYS_AHEAD)) e.date = `Choose a date within the next ${MAX_DAYS_AHEAD} days.`;
  if (!/^\d{2}:\d{2}$/.test(d.time)) e.time = "Choose a departure time.";
  else if (!e.date && d.date === now.date && d.time <= now.time) e.time = "Choose a time later than now.";
  if (!Number.isInteger(d.seats) || d.seats < 1 || d.seats > MAX_SEATS) e.seats = `Offer between 1 and ${MAX_SEATS} seats.`;
  else if (d.seats < minSeats) e.seats = `${minSeats} seats are already booked, so offer at least ${minSeats}.`;
  if (d.vehicle !== "car" && d.vehicle !== "suv") e.vehicle = "Choose car or SUV.";
  return e;
}

export function validateCost(d: Pick<PublishDraft, "costRupees" | "description">, routeKm: number): FieldErrors {
  const e: FieldErrors = {};
  const c = d.costRupees.trim().replace(/,/g, "");
  if (!c) e.costRupees = "Enter the estimated trip cost.";
  else if (c.startsWith("-")) e.costRupees = "The cost can't be negative.";
  else if (!RUPEES_RE.test(c)) e.costRupees = "Enter an amount in rupees, like 2380 or 2380.50.";
  else if (Number.isFinite(routeKm) && Number(c) > routeKm * MAX_RUPEES_PER_KM)
    e.costRupees = `That's more than ₹${MAX_RUPEES_PER_KM} per km. The most for ${routeKm} km is ₹${Math.floor(routeKm * MAX_RUPEES_PER_KM).toLocaleString("en-IN")}.`;
  if (d.description.length > MAX_DESCRIPTION) e.description = `Keep it to ${MAX_DESCRIPTION} characters.`;
  return e;
}

export function rupeesToPaise(rupees: string): number {
  return Math.round(Number(rupees.trim().replace(/,/g, "")) * 100);
}

/** Converts a valid draft into the database input (cumulative km for each stop, cost in paise). */
export function toPublishInput(d: PublishDraft): PublishRideInput {
  const route = routeOf(d);
  let cumulative = 0;
  const stops = d.stops.map((_, i) => {
    cumulative += Number(d.segmentKm[i]);
    return { placeName: route[i + 1] ?? "", kmFromOrigin: Math.round(cumulative * 10) / 10 };
  });
  const total = Math.round(totalKm(d.segmentKm.slice(0, d.stops.length + 1)) * 10) / 10;
  return {
    origin: route[0] ?? "",
    destination: route[route.length - 1] ?? "",
    departureDate: d.date,
    departureTime: d.time,
    vehicleCategory: d.vehicle,
    totalSeats: d.seats,
    totalDistanceKm: total,
    estimatedCostPaise: rupeesToPaise(d.costRupees),
    description: d.description.trim() || undefined,
    stops,
  };
}

/** Everything at once (used by the server). */
export function validateDraft(d: PublishDraft, now = nowInIndia()): FieldErrors {
  const route = validateRoute(d);
  const total = totalKm(d.segmentKm.slice(0, d.stops.length + 1));
  return { ...route, ...validateSchedule(d, now), ...validateCost(d, total) };
}
