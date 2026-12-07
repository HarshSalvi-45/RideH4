/**
 * Road routes from the free public OSRM service (OpenStreetMap data).
 * Used in the browser only, to draw routes and suggest distances. It is a
 * demonstration server with no uptime guarantee, so every caller has a fallback.
 */
import type { LatLng } from "./types";

const BASE = "https://router.project-osrm.org/route/v1/driving/";
const cache = new Map<string, Promise<RoadRoute | null>>();

export type RoadRoute = {
  /** Road distance of each stretch between consecutive points, in km (1 decimal). */
  legsKm: number[];
  /** Line to draw, as [lat, lng] pairs. */
  line: [number, number][];
};

export function roadRoute(points: LatLng[]): Promise<RoadRoute | null> {
  if (points.length < 2) return Promise.resolve(null);
  const coords = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
  const hit = cache.get(coords);
  if (hit) return hit;
  const job = (async (): Promise<RoadRoute | null> => {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(`${BASE}${coords}?overview=full&geometries=geojson&steps=false`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const json = await res.json();
      const route = json?.routes?.[0];
      if (json?.code !== "Ok" || !route) return null;
      return {
        legsKm: (route.legs as { distance: number }[]).map((l) => Math.round(l.distance / 100) / 10),
        line: (route.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as [number, number]),
      };
    } catch {
      return null;
    }
  })();
  cache.set(coords, job);
  job.then((r) => r === null && cache.delete(coords));
  return job;
}

/** Name of the town or village at a point (OpenStreetMap Nominatim). */
export async function placeNameAt(p: LatLng): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&accept-language=en&lat=${p.lat.toFixed(5)}&lon=${p.lng.toFixed(5)}`,
    );
    if (!res.ok) return null;
    const j = await res.json();
    const a = j?.address ?? {};
    const name: string | undefined = a.city || a.town || a.village || a.suburb || a.hamlet || a.county || j?.name;
    return name ? String(name).slice(0, 80) : null;
  } catch {
    return null;
  }
}

/** Search places by name (OpenStreetMap Nominatim), limited to India. */
export async function searchPlaces(q: string): Promise<{ name: string; label: string; lat: number; lng: number }[]> {
  if (q.trim().length < 2) return [];
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=5&accept-language=en&addressdetails=1&q=${encodeURIComponent(q.trim())}`,
    );
    if (!res.ok) return [];
    const list = (await res.json()) as { lat: string; lon: string; display_name: string; name?: string; address?: Record<string, string> }[];
    return list.map((r) => {
      const a = r.address ?? {};
      const name = r.name || a.city || a.town || a.village || r.display_name.split(",")[0];
      return { name: String(name).slice(0, 80), label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) };
    });
  } catch {
    return [];
  }
}
