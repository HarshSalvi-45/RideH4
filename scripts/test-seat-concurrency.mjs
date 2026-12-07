// RideH4 · Part 13 · Simultaneous seat requests against the live Supabase project.
//
//   npm run test:seats
//
// Signs in as the sample members (Kunal publishes, Aditi and Neha ask for seats) with the public
// anon key, exactly like the app does, and sends several requests at the same moment. Checks that
// the database never gives out more seats than exist and never counts an acceptance twice.
//
// The service-role key is used only at the start and end, to delete the test journeys
// (marked "__rideh4_test__"). It never leaves this script and is never sent to a browser.

import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SAMPLE_PASSWORD = "RideH4-demo-2026"; // same as scripts/seed-users.mjs (fictional demo accounts)
const TAG = "__rideh4_test__";
const ROUNDS = Number(process.argv[2] ?? 3);

if (!URL || !ANON || !SERVICE) {
  console.error("Missing Supabase settings. Run this with: npm run test:seats");
  process.exit(1);
}

const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });

async function member(email) {
  const client = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: SAMPLE_PASSWORD });
  if (error) throw new Error(`Couldn't log in as ${email}: ${error.message}. Run npm run seed:users first.`);
  return client;
}

async function cleanup() {
  const { data: rides } = await admin.from("rides").select("id").eq("description", TAG);
  const ids = (rides ?? []).map((r) => r.id);
  if (ids.length) {
    await admin.from("notifications").delete().in("ride_id", ids);
    await admin.from("rides").delete().in("id", ids);
  }
}

function dayAhead(n) {
  const d = new Date(Date.now() + 5.5 * 3600_000); // India time
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function rpc(client, fn, args) {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data;
}

/** Runs all calls at the same moment; returns how many succeeded and the error messages. */
async function race(calls) {
  const results = await Promise.all(calls.map((call) => call().then(() => null, (e) => e.message)));
  const errors = results.filter(Boolean);
  return { ok: results.length - errors.length, errors };
}

async function seats(rideId) {
  // Read as the publisher (like the journey page does); the service role is only for clean-up.
  const { data, error } = await kunal.rpc("ride_seat_summary", { p_ride: rideId });
  if (error) throw new Error(`ride_seat_summary: ${error.message}`);
  const { data: ride } = await admin.from("rides").select("available_seats, status").eq("id", rideId).single();
  return { ...(data?.[0] ?? {}), available: ride?.available_seats, status: ride?.status };
}

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log(`  FAIL ${name}: ${detail}`);
  }
}

const [kunal, aditi, neha] = await Promise.all([
  member("kunal@rideh4.example"),
  member("aditi@rideh4.example"),
  member("neha@rideh4.example"),
]);
const publish = (seatCount, day) =>
  rpc(kunal, "publish_ride", {
    p_origin: "Pune", p_destination: "Satara", p_departure_date: dayAhead(day), p_departure_time: "08:00",
    p_vehicle_category: "car", p_total_seats: seatCount, p_total_distance_km: 112,
    p_estimated_cost_paise: 112000, p_description: TAG, p_stops: [],
  });
const ask = (client, ride, n) => rpc(client, "request_to_join", { p_ride: ride, p_pickup: 0, p_dropoff: 1, p_seats: n, p_message: null });
const accept = (req) => () => rpc(kunal, "respond_to_join_request", { p_request: req, p_accept: true, p_note: null });

await cleanup();
console.log(`RideH4 live simultaneous seat tests (${ROUNDS} rounds) on ${new globalThis.URL(URL).host}`);

try {
  for (let r = 1; r <= ROUNDS; r++) {
    // A. Last seat: capacity 1, two passengers waiting, both accepted at the same moment
    let ride = await publish(1, 20);
    let reqs = [await ask(aditi, ride, 1), await ask(neha, ride, 1)];
    let res = await race(reqs.map(accept));
    let s = await seats(ride);
    check(`A last seat (round ${r})`, res.ok === 1 && s.occupied_seats === 1 && s.available === 0 && s.status === "full",
      `accepted ${res.ok}, ${JSON.stringify(s)}`);
    if (r === 1) console.log(`  A. capacity 1, 2 accepts at once → ${res.ok} accepted, occupied ${s.occupied_seats}/1, ${s.status}. Other: ${res.errors[0] ?? "-"}`);

    // B. The same request accepted 8 times at once: counted once
    ride = await publish(3, 21);
    const one = await ask(aditi, ride, 1);
    res = await race(Array.from({ length: 8 }, () => accept(one)));
    s = await seats(ride);
    check(`B duplicate accept (round ${r})`, res.ok === 1 && s.occupied_seats === 1 && s.available === 2,
      `accepted ${res.ok}, ${JSON.stringify(s)}`);
    if (r === 1) console.log(`  B. one request accepted 8× at once → ${res.ok} succeeded, occupied ${s.occupied_seats}/3, available ${s.available}`);

    // C. Capacity 3, two 2-seat requests accepted at once: only one fits
    ride = await publish(3, 22);
    reqs = [await ask(aditi, ride, 2), await ask(neha, ride, 2)];
    res = await race(reqs.map(accept));
    s = await seats(ride);
    check(`C capacity 3, 2+2 (round ${r})`, res.ok === 1 && s.occupied_seats === 2 && s.remaining_seats === 1,
      `accepted ${res.ok}, ${JSON.stringify(s)}`);
    if (r === 1) console.log(`  C. capacity 3, two 2-seat accepts at once → ${res.ok} accepted, occupied ${s.occupied_seats}/3`);

    // D. One passenger sends 6 requests at once: only one is kept
    ride = await publish(2, 23);
    res = await race(Array.from({ length: 6 }, () => () => ask(neha, ride, 1)));
    const { count } = await admin.from("join_requests").select("id", { count: "exact", head: true }).eq("ride_id", ride).eq("status", "pending");
    check(`D duplicate requests (round ${r})`, res.ok === 1 && count === 1, `stored ${res.ok}, pending ${count}`);
    if (r === 1) console.log(`  D. one passenger, 6 requests at once → ${res.ok} stored, ${count} pending`);

    // E. Cancel gives the seat back exactly once (two cancels at once)
    ride = await publish(1, 24);
    await accept(await ask(aditi, ride, 1))();
    res = await race([0, 1].map(() => () => rpc(aditi, "cancel_participation", { p_ride: ride })));
    s = await seats(ride);
    check(`E double cancel (round ${r})`, res.ok === 1 && s.available === 1 && s.status === "open",
      `cancelled ${res.ok}, ${JSON.stringify(s)}`);
    if (r === 1) console.log(`  E. seat cancelled twice at once → ${res.ok} cancelled, available ${s.available}/1, ${s.status}`);

    await cleanup();
  }
} finally {
  await cleanup();
}

console.log(`Result: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
