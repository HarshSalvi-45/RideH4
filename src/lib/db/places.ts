import "server-only";
import { coordsOf, nameKey } from "@/lib/geo/coords";
import type { LatLng, NamedPoint } from "@/lib/geo/types";
import { createClient } from "@/lib/supabase/server";

/** Saved map coordinates (public.places) for the given place names, keyed by lower-case name. */
export async function getSavedCoords(names: string[]): Promise<Record<string, LatLng>> {
  const keys = [...new Set(names.map(nameKey).filter(Boolean))].slice(0, 30);
  if (!keys.length) return {};
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("places").select("name_key, lat, lng").in("name_key", keys);
    if (error || !data) return {};
    return Object.fromEntries(data.map((p) => [p.name_key as string, { lat: Number(p.lat), lng: Number(p.lng) }]));
  } catch {
    return {};
  }
}

/** Route names → map points (null where no location is known). */
export async function routePoints(names: string[]): Promise<(NamedPoint | null)[]> {
  const saved = await getSavedCoords(names);
  return names.map((name) => {
    const c = coordsOf(name, saved);
    return c ? { name, ...c } : null;
  });
}

/** Save map-picked places for the current member (ignored if a name is already saved). */
export async function savePlaces(picked: Record<string, LatLng>, used: string[]): Promise<void> {
  const supabase = await createClient();
  const usedKeys = new Set(used.map(nameKey));
  const names = used.filter((n, i) => used.findIndex((m) => nameKey(m) === nameKey(n)) === i);
  for (const name of names) {
    const p = picked[nameKey(name)];
    if (!p || !usedKeys.has(nameKey(name)) || coordsOf(name)) continue;
    await supabase.rpc("save_place", { p_name: name, p_lat: p.lat, p_lng: p.lng });
  }
}
