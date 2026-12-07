/**
 * Find Ride: reading and checking search input from the page address (?from=…&to=…).
 * Shared by the search form (browser) and the Find page (server).
 */
import { addDays, MAX_DAYS_AHEAD } from "./validation";

export type SearchQuery = {
  from: string;
  to: string;
  date: string; // YYYY-MM-DD or ""
  time: string; // preferred departure HH:MM or ""
  seats: number;
  vehicle: "" | "car" | "suv";
  after: string; // earliest departure HH:MM or ""
  before: string; // latest departure HH:MM or ""
};

export const EMPTY_SEARCH: SearchQuery = { from: "", to: "", date: "", time: "", seats: 1, vehicle: "", after: "", before: "" };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const clean = (s: string) => s.trim().replace(/\s+/g, " ").slice(0, 120);

export function parseSearch(params: Params): SearchQuery {
  const seats = Number(one(params.seats) || 1);
  const vehicle = one(params.vehicle);
  return {
    from: clean(one(params.from)),
    to: clean(one(params.to)),
    date: one(params.date).trim(),
    time: one(params.time).trim(),
    seats: Number.isFinite(seats) ? seats : Number.NaN,
    vehicle: vehicle === "car" || vehicle === "suv" ? vehicle : "",
    after: one(params.after).trim(),
    before: one(params.before).trim(),
  };
}

const PLACE_RE = /^[A-Za-zÀ-ɏऀ-ॿ][A-Za-zÀ-ɏऀ-ॿ0-9 .'()-]*$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateSearch(q: SearchQuery, today: string): Record<string, string> {
  const e: Record<string, string> = {};
  for (const [key, label] of [
    ["from", "pickup"],
    ["to", "drop-off"],
  ] as const) {
    const v = q[key];
    if (!v) continue;
    if (v.length < 2) e[key] = `Enter at least 2 characters for the ${label}.`;
    else if (v.length > 80) e[key] = "Use 80 characters or fewer.";
    else if (!PLACE_RE.test(v)) e[key] = "Use letters, numbers, spaces and . ' ( ) - only.";
  }
  if (q.from && q.to && !e.from && !e.to && q.from.toLowerCase() === q.to.toLowerCase())
    e.to = "Pickup and drop-off must be different places.";
  if (q.date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(q.date) || Number.isNaN(Date.parse(q.date))) e.date = "Choose a valid date.";
    else if (q.date < today) e.date = "Choose today or a later date.";
    else if (q.date > addDays(today, MAX_DAYS_AHEAD)) e.date = `Journeys are published up to ${MAX_DAYS_AHEAD} days ahead.`;
  }
  if (q.time && !TIME_RE.test(q.time)) e.time = "Choose a valid time.";
  if (!Number.isInteger(q.seats) || q.seats < 1 || q.seats > 4) e.seats = "Choose between 1 and 4 seats.";
  if (q.after && !TIME_RE.test(q.after)) e.after = "Choose a valid time.";
  if (q.before && !TIME_RE.test(q.before)) e.before = "Choose a valid time.";
  if (q.after && q.before && !e.after && !e.before && q.after > q.before) e.before = "Must be later than the earliest time.";
  return e;
}

/** Builds a /find address from a query (only non-empty values). */
export function searchHref(q: Partial<SearchQuery>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === "" || v === undefined || (k === "seats" && Number(v) === 1)) continue;
    p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `/find?${s}` : "/find";
}

export function hasFilters(q: SearchQuery): boolean {
  return Boolean(q.vehicle || q.after || q.before || q.seats > 1);
}
