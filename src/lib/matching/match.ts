/**
 * RideH4 route compatibility matching: a transparent, rule-based algorithm.
 *
 * Given a passenger's request (pickup, drop-off, date, time, seats) and a published journey
 * (start, ordered stops, destination, date, times, free seats per stretch), it checks
 * eight factors in order, gives each a status, and combines them into a verdict:
 *
 *   any "fail"     → Not compatible
 *   any "partial"  → Potentially compatible (worth asking the publisher)
 *   otherwise      → Compatible
 *
 * Every check carries a plain-English message, so the result can always be explained.
 * No road distances, GPS or map services are used: places are compared by normalised name,
 * and "nearby" means "in the same district" according to the predefined place list.
 *
 * This file has no imports so it can run in the browser, on the server, and in plain Node tests.
 * Full documentation: documentation/10-matching-algorithm.md
 */

/* ------------------------------------------------------------------ Types */

export type PlaceInfo = { name: string; district: string };

export type JourneyForMatch = {
  id: string;
  origin: string;
  destination: string;
  /** Intermediate stops in route order. kmFromOrigin is the publisher's stated distance. */
  stops: { name: string; time: string | null; kmFromOrigin: number }[];
  totalKm: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM or HH:MM:SS (departure from the start)
  status: string; // open, full, confirmed, started, completed, cancelled, expired
  /** Free seats on each stretch: index i = stretch from route position i to i+1. */
  freeSeats: number[];
};

export type PassengerRequest = {
  from: string;
  to: string;
  date?: string; // YYYY-MM-DD; omit for any date
  time?: string; // preferred pickup time HH:MM; omit for any time
  /** How far from the preferred time is still fine. Default 60 minutes. */
  flexMinutes?: number;
  seats: number;
};

export type Factor = "availability" | "start" | "destination" | "order" | "overlap" | "date" | "time" | "seats";
export type CheckStatus = "pass" | "partial" | "fail" | "info";
export type Check = { factor: Factor; status: CheckStatus; message: string };
export type Verdict = "compatible" | "potential" | "not_compatible";

export type MatchResult = {
  journeyId: string;
  verdict: Verdict;
  /** Route positions used for the passenger (0 = start, last = destination), when they could be found. */
  pickupIndex: number | null;
  dropoffIndex: number | null;
  /** Seats free on every stretch of the passenger's part. */
  freeOnPart: number | null;
  checks: Check[];
  summary: string;
};

export const FACTOR_LABELS: Record<Factor, string> = {
  availability: "Journey open",
  start: "Starting location",
  destination: "Destination",
  order: "Order of places",
  overlap: "Route overlap",
  date: "Travel date",
  time: "Departure time",
  seats: "Seats",
};

export const VERDICT_LABELS: Record<Verdict, string> = {
  compatible: "Compatible",
  potential: "Potentially compatible",
  not_compatible: "Not compatible",
};

/* ------------------------------------------------------------ Normalising */

/** Other spellings and old names → the name used in the place list (already normalised). */
const ALIASES: Record<string, string> = {
  poona: "pune",
  bombay: "mumbai",
  aurangabad: "chhatrapati sambhajinagar",
  sambhajinagar: "chhatrapati sambhajinagar",
  "chh sambhajinagar": "chhatrapati sambhajinagar",
  ahilyanagar: "ahmednagar",
  ahmadnagar: "ahmednagar",
  "nagar": "ahmednagar",
  kolhapur: "kolhapur",
  karhad: "karad",
  lonavla: "lonavala",
  mahabaleshwar: "mahabaleshwar",
};

/**
 * "  SATARA " → "satara", "Chhatrapati  Sambhajinagar" → "chhatrapati sambhajinagar",
 * "Poona" → "pune". Removes accents, punctuation and extra spaces, then applies aliases.
 */
export function normalisePlace(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return ALIASES[base] ?? base;
}

function districtOf(name: string, places: PlaceInfo[]): string | null {
  const n = normalisePlace(name);
  const p = places.find((x) => normalisePlace(x.name) === n);
  return p ? p.district : null;
}

/* --------------------------------------------------------------- Helpers */

const toMinutes = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return h * 60 + m;
};

function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

function clock(t: string): string {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
}

function shortDate(d: string): string {
  const [y, mo, da] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(y ?? 1970, (mo ?? 1) - 1, da ?? 1)),
  );
}

function positionLabel(i: number, last: number): string {
  return i === 0 ? "the start" : i === last ? "the destination" : `stop ${i}`;
}

/* -------------------------------------------------------------- Algorithm */

export function matchJourney(
  journey: JourneyForMatch,
  req: PassengerRequest,
  ctx: { now: { date: string; time: string }; places: PlaceInfo[] },
): MatchResult {
  const route = [journey.origin, ...journey.stops.map((s) => s.name), journey.destination];
  const norm = route.map(normalisePlace);
  const last = route.length - 1;
  const kmAt = (i: number) => (i === 0 ? 0 : i === last ? journey.totalKm : (journey.stops[i - 1]?.kmFromOrigin ?? 0));
  const routeText = route.join(" → ");
  const checks: Check[] = [];
  const flex = req.flexMinutes ?? 60;

  // 1. Availability: open and not departed
  const departed = `${journey.date} ${journey.time.slice(0, 5)}` <= `${ctx.now.date} ${ctx.now.time}`;
  if (journey.status === "cancelled") checks.push({ factor: "availability", status: "fail", message: "This journey was cancelled." });
  else if (journey.status === "confirmed")
    checks.push({ factor: "availability", status: "fail", message: "The publisher has confirmed this journey and isn't taking more requests." });
  else if (["started", "completed", "expired"].includes(journey.status) || departed)
    checks.push({ factor: "availability", status: "fail", message: "This journey has already left." });
  else checks.push({ factor: "availability", status: "pass", message: "The journey is open for requests." });

  // 2. Starting location: an exact place on the route (not the destination), or the same district
  const from = normalisePlace(req.from);
  let pickup: number | null = null;
  const exactPickup = norm.findIndex((n, i) => n === from && i < last);
  if (exactPickup >= 0) {
    pickup = exactPickup;
    checks.push({
      factor: "start",
      status: "pass",
      message: `${route[exactPickup]} is ${positionLabel(exactPickup, last)} of this journey.`,
    });
  } else if (norm[last] === from) {
    pickup = last;
    checks.push({ factor: "start", status: "fail", message: `${route[last]} is where this journey ends, so it can't be a pickup.` });
  } else {
    const d = districtOf(req.from, ctx.places);
    const near = d ? route.findIndex((n, i) => i < last && districtOf(n, ctx.places) === d) : -1;
    if (near >= 0) {
      pickup = near;
      checks.push({
        factor: "start",
        status: "partial",
        message: `${req.from.trim()} isn't on the route, but ${route[near]} (${positionLabel(near, last)}) is in the same district (${d}). Ask the publisher about a pickup.`,
      });
    } else {
      checks.push({ factor: "start", status: "fail", message: `${req.from.trim()} isn't on this route (${routeText}).` });
    }
  }

  // 3. Destination: the journey's destination or an intermediate stop, or the same district
  const to = normalisePlace(req.to);
  let dropoff: number | null = null;
  const exactDrop = norm.lastIndexOf(to);
  if (exactDrop > 0) {
    dropoff = exactDrop;
    checks.push({
      factor: "destination",
      status: "pass",
      message: `${route[exactDrop]} is ${exactDrop === last ? "the journey's destination" : `an intermediate stop (stop ${exactDrop})`}.`,
    });
  } else if (exactDrop === 0) {
    dropoff = 0;
    checks.push({ factor: "destination", status: "fail", message: `${route[0]} is where this journey starts, so it can't be a drop-off.` });
  } else {
    const d = districtOf(req.to, ctx.places);
    // First same-district place after the pickup: the shortest part, so the lowest share.
    const after = pickup !== null && pickup < last ? pickup + 1 : 1;
    let near = -1;
    if (d) for (let i = after; i <= last; i++) if (districtOf(route[i] ?? "", ctx.places) === d) { near = i; break; }
    if (near > 0) {
      dropoff = near;
      checks.push({
        factor: "destination",
        status: "partial",
        message: `${req.to.trim()} isn't on the route, but ${route[near]} (${positionLabel(near, last)}) is in the same district (${d}). You may need to travel on from there.`,
      });
    } else {
      checks.push({ factor: "destination", status: "fail", message: `${req.to.trim()} isn't on this route (${routeText}).` });
    }
  }

  // 4. Order: pickup must come before drop-off
  const orderOk = pickup !== null && dropoff !== null && pickup < dropoff;
  if (pickup !== null && dropoff !== null) {
    if (from === to) checks.push({ factor: "order", status: "fail", message: "Pickup and drop-off are the same place." });
    else if (orderOk)
      checks.push({ factor: "order", status: "pass", message: `${route[pickup]} comes before ${route[dropoff]} on this route.` });
    else
      checks.push({
        factor: "order",
        status: "fail",
        message: `Wrong direction: this journey reaches ${route[dropoff]} before ${route[pickup]}.`,
      });
  } else {
    checks.push({ factor: "order", status: "info", message: "Order can't be checked until both places are on the route." });
  }

  // 5. Route overlap (information only; distances are the publisher's stated values)
  if (orderOk && pickup !== null && dropoff !== null) {
    const stretches = dropoff - pickup;
    const km = Math.round((kmAt(dropoff) - kmAt(pickup)) * 10) / 10;
    const pct = journey.totalKm > 0 ? Math.round((km / journey.totalKm) * 100) : 0;
    checks.push({
      factor: "overlap",
      status: "info",
      message:
        stretches === last
          ? `You'd travel the whole route (${journey.totalKm} km).`
          : `You'd share ${stretches} of ${last} stretches: ${route[pickup]} → ${route[dropoff]}, about ${km} of ${journey.totalKm} km (${pct}%), as stated by the publisher.`,
    });
  }

  // 6. Date
  if (req.date) {
    const diff = dayDiff(journey.date, req.date);
    if (diff === 0) checks.push({ factor: "date", status: "pass", message: `Leaves on your date, ${shortDate(journey.date)}.` });
    else if (Math.abs(diff) === 1)
      checks.push({
        factor: "date",
        status: "partial",
        message: `Leaves the day ${diff < 0 ? "before" : "after"} your date (${shortDate(journey.date)}).`,
      });
    else
      checks.push({
        factor: "date",
        status: "fail",
        message: `Leaves on ${shortDate(journey.date)}, ${Math.abs(diff)} days ${diff < 0 ? "before" : "after"} your date.`,
      });
  } else {
    checks.push({ factor: "date", status: "info", message: `No date chosen. This journey leaves on ${shortDate(journey.date)}.` });
  }

  // 7. Time at the pickup (start time, or the stop's planned time if the publisher gave one)
  const pickupTime =
    pickup === null ? null : pickup === 0 ? journey.time.slice(0, 5) : (journey.stops[pickup - 1]?.time?.slice(0, 5) ?? null);
  if (req.time) {
    if (pickup === null) {
      checks.push({ factor: "time", status: "info", message: "Time can't be checked without a pickup on the route." });
    } else if (!pickupTime) {
      checks.push({
        factor: "time",
        status: "partial",
        message: `No time was given for ${route[pickup]}; the journey leaves ${route[0]} at ${clock(journey.time)}. Check with the publisher.`,
      });
    } else {
      const gap = Math.abs(toMinutes(pickupTime) - toMinutes(req.time));
      const when = `Pickup around ${clock(pickupTime)} at ${route[pickup]}`;
      if (gap <= flex) checks.push({ factor: "time", status: "pass", message: `${when}, within ${formatDuration(flex)} of your ${clock(req.time)}.` });
      else if (gap <= flex * 2)
        checks.push({ factor: "time", status: "partial", message: `${when}, ${formatDuration(gap)} from your ${clock(req.time)}.` });
      else checks.push({ factor: "time", status: "fail", message: `${when}, ${formatDuration(gap)} from your ${clock(req.time)}: too far apart.` });
    }
  } else if (pickupTime && pickup !== null) {
    checks.push({ factor: "time", status: "info", message: `Pickup around ${clock(pickupTime)} at ${route[pickup]}.` });
  }

  // 8. Seats on every stretch of the passenger's part
  let freeOnPart: number | null = null;
  if (orderOk && pickup !== null && dropoff !== null) {
    const part = journey.freeSeats.slice(pickup, dropoff);
    freeOnPart = part.length ? Math.min(...part) : 0;
    if (freeOnPart >= req.seats)
      checks.push({
        factor: "seats",
        status: "pass",
        message: `${freeOnPart} ${freeOnPart === 1 ? "seat is" : "seats are"} free on every stretch of your part (you need ${req.seats}).`,
      });
    else {
      const k = part.findIndex((f) => f < req.seats);
      const where = `${route[pickup + k]} → ${route[pickup + k + 1]}`;
      checks.push({
        factor: "seats",
        status: "fail",
        message:
          freeOnPart === 0
            ? `No seats are free on ${where}.`
            : `Only ${part[k]} ${part[k] === 1 ? "seat is" : "seats are"} free on ${where}; you need ${req.seats}.`,
      });
    }
  }

  // Verdict
  const verdict: Verdict = checks.some((c) => c.status === "fail")
    ? "not_compatible"
    : checks.some((c) => c.status === "partial")
      ? "potential"
      : "compatible";

  // A wrong-direction journey is easiest to understand as "goes the other way", so that reason leads.
  const firstFail = checks.find((c) => c.factor === "order" && c.status === "fail") ?? checks.find((c) => c.status === "fail");
  const partials = checks.filter((c) => c.status === "partial");
  const summary =
    verdict === "not_compatible"
      ? (firstFail?.message ?? "Not compatible.")
      : verdict === "potential"
        ? `Could work: ${partials.map((p) => p.message).join(" ")}`
        : `${route[pickup ?? 0]} → ${route[dropoff ?? last]} fits this journey${req.date ? " on your date" : ""}${req.time ? " at a suitable time" : ""}, with seats free.`;

  return { journeyId: journey.id, verdict, pickupIndex: pickup, dropoffIndex: dropoff, freeOnPart, checks, summary };
}

/** Sorts results: compatible first, then potential, then the rest; ties by date and time. */
export function rankResults<T extends { result: MatchResult; date: string; time: string }>(items: T[]): T[] {
  const order: Record<Verdict, number> = { compatible: 0, potential: 1, not_compatible: 2 };
  return [...items].sort(
    (a, b) => order[a.result.verdict] - order[b.result.verdict] || `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`),
  );
}
