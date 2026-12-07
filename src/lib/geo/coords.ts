import { PLACES } from "@/lib/places";
import type { LatLng } from "./types";

export const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** Coordinates of a place from the built-in list, or from extra (picked / saved) places. */
export function coordsOf(name: string, extra?: Record<string, LatLng>): LatLng | null {
  const key = nameKey(name);
  if (!key) return null;
  const known = PLACES.find((p) => p.name.toLowerCase() === key);
  if (known) return { lat: known.lat, lng: known.lng };
  return extra?.[key] ?? null;
}

/** Rough check that a point is in India (same box as the database check). */
export function inIndia(p: LatLng): boolean {
  return p.lat >= 6 && p.lat <= 37.5 && p.lng >= 68 && p.lng <= 97.5;
}
