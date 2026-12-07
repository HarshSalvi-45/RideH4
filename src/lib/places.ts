/**
 * Predefined places for the prototype (no map APIs).
 * Coordinates are approximate and used only to SUGGEST road distances:
 * straight-line distance × 1.2, rounded. Publishers can always change a distance,
 * and can type places that aren't on this list (then they enter the distance themselves).
 */

export type Place = { id: string; name: string; district: string; lat: number; lng: number };

export const PLACES: Place[] = [
  { id: "pune", name: "Pune", district: "Pune", lat: 18.5204, lng: 73.8567 },
  { id: "chakan", name: "Chakan", district: "Pune", lat: 18.7606, lng: 73.8636 },
  { id: "lonavala", name: "Lonavala", district: "Pune", lat: 18.7546, lng: 73.4062 },
  { id: "baramati", name: "Baramati", district: "Pune", lat: 18.1517, lng: 74.577 },
  { id: "shirur", name: "Shirur", district: "Pune", lat: 18.8257, lng: 74.3753 },
  { id: "mumbai", name: "Mumbai", district: "Mumbai", lat: 19.076, lng: 72.8777 },
  { id: "satara", name: "Satara", district: "Satara", lat: 17.6805, lng: 74.0183 },
  { id: "wai", name: "Wai", district: "Satara", lat: 17.9524, lng: 73.8916 },
  { id: "mahabaleshwar", name: "Mahabaleshwar", district: "Satara", lat: 17.9237, lng: 73.6586 },
  { id: "phaltan", name: "Phaltan", district: "Satara", lat: 17.9917, lng: 74.4318 },
  { id: "karad", name: "Karad", district: "Satara", lat: 17.289, lng: 74.181 },
  { id: "islampur", name: "Islampur", district: "Sangli", lat: 17.0473, lng: 74.2643 },
  { id: "sangli", name: "Sangli", district: "Sangli", lat: 16.8524, lng: 74.5815 },
  { id: "miraj", name: "Miraj", district: "Sangli", lat: 16.8222, lng: 74.645 },
  { id: "kolhapur", name: "Kolhapur", district: "Kolhapur", lat: 16.705, lng: 74.2433 },
  { id: "solapur", name: "Solapur", district: "Solapur", lat: 17.6599, lng: 75.9064 },
  { id: "ahmednagar", name: "Ahmednagar", district: "Ahmednagar", lat: 19.0948, lng: 74.748 },
  { id: "shirdi", name: "Shirdi", district: "Ahmednagar", lat: 19.7645, lng: 74.4769 },
  {
    id: "aurangabad",
    name: "Chhatrapati Sambhajinagar",
    district: "Chhatrapati Sambhajinagar",
    lat: 19.8762,
    lng: 75.3433,
  },
  { id: "nashik", name: "Nashik", district: "Nashik", lat: 19.9975, lng: 73.7898 },
];

export function placeName(id: string): string {
  return PLACES.find((p) => p.id === id)?.name ?? id;
}

export function findPlaceByName(name: string): Place | undefined {
  const n = name.trim().toLowerCase();
  return PLACES.find((p) => p.name.toLowerCase() === n);
}

/** Suggested road distance in km between two named places, or null if either is unknown. */
export function suggestKm(from: string, to: string): number | null {
  const a = findPlaceByName(from);
  const b = findPlaceByName(to);
  if (!a || !b || a.id === b.id) return null;
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.max(1, Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.2));
}
