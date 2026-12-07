/**
 * Tests for the RideH4 route matching algorithm.
 * Run with: npm run test:matching
 * Uses only sample data: no database, GPS or map services.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchJourney, normalisePlace, rankResults, type JourneyForMatch, type PassengerRequest } from "./match.ts";
import { PLACES } from "../places.ts";

const ctx = { now: { date: "2026-12-06", time: "08:00" }, places: PLACES };

/** Pune → Satara → Karad → Sangli on 10 Dec at 7:00, 3 free seats on every stretch. */
const southRoute: JourneyForMatch = {
  id: "south",
  origin: "Pune",
  destination: "Sangli",
  stops: [
    { name: "Satara", time: "09:00", kmFromOrigin: 112 },
    { name: "Karad", time: "10:00", kmFromOrigin: 165 },
  ],
  totalKm: 235,
  date: "2026-12-10",
  time: "07:00",
  status: "open",
  freeSeats: [3, 3, 3],
};

const ask = (over: Partial<PassengerRequest>): PassengerRequest => ({
  from: "Pune",
  to: "Sangli",
  date: "2026-12-10",
  time: "07:00",
  seats: 1,
  ...over,
});
const run = (req: PassengerRequest, journey: JourneyForMatch = southRoute) => matchJourney(journey, req, ctx);
const statusOf = (r: ReturnType<typeof run>, factor: string) => r.checks.find((c) => c.factor === factor)?.status;

test("exact route match is compatible", () => {
  const r = run(ask({}));
  assert.equal(r.verdict, "compatible");
  assert.equal(r.pickupIndex, 0);
  assert.equal(r.dropoffIndex, 3);
  assert.equal(r.freeOnPart, 3);
  assert.ok(r.checks.every((c) => c.status !== "fail" && c.status !== "partial"));
});

test("destination at an intermediate stop is compatible", () => {
  const r = run(ask({ to: "Satara" }));
  assert.equal(r.verdict, "compatible");
  assert.equal(r.dropoffIndex, 1);
  assert.match(r.checks.find((c) => c.factor === "destination")!.message, /intermediate stop/);
  assert.match(r.checks.find((c) => c.factor === "overlap")!.message, /1 of 3 stretches/);
});

test("pickup at an intermediate stop uses that stop's planned time", () => {
  const r = run(ask({ from: "Satara", to: "Karad", time: "09:15" }));
  assert.equal(r.verdict, "compatible");
  assert.equal(r.pickupIndex, 1);
  assert.match(r.checks.find((c) => c.factor === "time")!.message, /9:00 am at Satara/);
});

test("reverse route is not compatible", () => {
  const r = run(ask({ from: "Sangli", to: "Pune" }));
  assert.equal(r.verdict, "not_compatible");
  assert.equal(statusOf(r, "start"), "fail"); // Sangli is the end of the journey
  assert.equal(statusOf(r, "destination"), "fail"); // Pune is the start
  assert.match(r.summary, /Wrong direction/);
});

test("different starting point (not on route, different district) is not compatible", () => {
  const r = run(ask({ from: "Kolhapur", to: "Sangli" }));
  assert.equal(r.verdict, "not_compatible");
  assert.equal(statusOf(r, "start"), "fail");
  assert.match(r.summary, /Kolhapur isn't on this route/);
});

test("starting point in the same district as a stop is potentially compatible", () => {
  const r = run(ask({ from: "Wai", to: "Sangli", time: undefined }));
  assert.equal(r.verdict, "potential");
  assert.equal(statusOf(r, "start"), "partial");
  assert.equal(r.pickupIndex, 1); // Satara, same district as Wai
});

test("destination in the same district picks the first such place after the pickup", () => {
  const hills: JourneyForMatch = {
    ...southRoute,
    id: "hills",
    destination: "Mahabaleshwar",
    stops: [{ name: "Wai", time: null, kmFromOrigin: 90 }],
    totalKm: 120,
    freeSeats: [3, 3],
  };
  const r = run(ask({ to: "Satara", time: undefined }), hills);
  assert.equal(r.verdict, "potential");
  assert.equal(r.dropoffIndex, 1); // Wai, not Mahabaleshwar
});

test("incorrect stop order is not compatible", () => {
  const r = run(ask({ from: "Karad", to: "Satara", time: undefined }));
  assert.equal(r.verdict, "not_compatible");
  assert.equal(statusOf(r, "order"), "fail");
  assert.match(r.summary, /Wrong direction/);
});

test("same travel date passes, one day apart is potential, three days apart is not compatible", () => {
  assert.equal(run(ask({ date: "2026-12-10" })).verdict, "compatible");
  const nextDay = run(ask({ date: "2026-12-09" }));
  assert.equal(nextDay.verdict, "potential");
  assert.equal(statusOf(nextDay, "date"), "partial");
  const far = run(ask({ date: "2026-12-13" }));
  assert.equal(far.verdict, "not_compatible");
  assert.equal(statusOf(far, "date"), "fail");
});

test("no date given is not held against the journey", () => {
  const r = run(ask({ date: undefined }));
  assert.equal(r.verdict, "compatible");
  assert.equal(statusOf(r, "date"), "info");
});

test("departure times: within 1 h pass, within 2 h potential, further not compatible", () => {
  assert.equal(statusOf(run(ask({ time: "07:45" })), "time"), "pass");
  const twoHours = run(ask({ time: "08:30" }));
  assert.equal(twoHours.verdict, "potential");
  const far = run(ask({ time: "18:00" }));
  assert.equal(far.verdict, "not_compatible");
  assert.equal(statusOf(far, "time"), "fail");
});

test("a stop with no planned time is potential, not a guess", () => {
  const noTimes: JourneyForMatch = { ...southRoute, stops: southRoute.stops.map((s) => ({ ...s, time: null })) };
  const r = run(ask({ from: "Satara", to: "Sangli", time: "09:00" }), noTimes);
  assert.equal(r.verdict, "potential");
  assert.equal(statusOf(r, "time"), "partial");
});

test("no available seats is not compatible", () => {
  const full: JourneyForMatch = { ...southRoute, freeSeats: [0, 0, 0], status: "full" };
  const r = run(ask({}), full);
  assert.equal(r.verdict, "not_compatible");
  assert.equal(statusOf(r, "seats"), "fail");
  assert.match(r.summary, /No seats are free/);
});

test("seats are checked only on the passenger's own stretches", () => {
  const partFull: JourneyForMatch = { ...southRoute, freeSeats: [2, 2, 0] }; // Karad → Sangli full
  assert.equal(run(ask({ to: "Karad" }), partFull).verdict, "compatible");
  const r = run(ask({ to: "Sangli" }), partFull);
  assert.equal(r.verdict, "not_compatible");
  assert.match(r.summary, /Karad → Sangli/);
});

test("asking for more seats than are free is not compatible", () => {
  const r = run(ask({ seats: 4 }));
  assert.equal(r.verdict, "not_compatible");
  assert.match(r.summary, /Only 3 seats are free/);
});

test("cancelled and departed journeys are not compatible", () => {
  assert.equal(run(ask({}), { ...southRoute, status: "cancelled" }).verdict, "not_compatible");
  assert.equal(run(ask({ date: "2026-12-06" }), { ...southRoute, date: "2026-12-06", time: "06:00" }).verdict, "not_compatible");
});

test("a confirmed journey takes no more passengers", () => {
  const r = run(ask({}), { ...southRoute, status: "confirmed" });
  assert.equal(r.verdict, "not_compatible");
  assert.match(r.summary, /confirmed this journey/);
});

test("place names are normalised and old names are accepted", () => {
  assert.equal(normalisePlace("  SATARA "), "satara");
  assert.equal(normalisePlace("Poona"), "pune");
  assert.equal(normalisePlace("Aurangabad"), "chhatrapati sambhajinagar");
  assert.equal(run(ask({ from: "poona", to: " SANGLI." })).verdict, "compatible");
});

test("pickup and drop-off at the same place is not compatible", () => {
  assert.equal(run(ask({ from: "Satara", to: "Satara" })).verdict, "not_compatible");
});

test("results are ranked compatible, then potential, then not compatible", () => {
  const items = [
    { result: run(ask({ from: "Kolhapur" })), date: "2026-12-10", time: "07:00" },
    { result: run(ask({ date: "2026-12-09" })), date: "2026-12-10", time: "07:00" },
    { result: run(ask({})), date: "2026-12-10", time: "07:00" },
  ];
  assert.deepEqual(
    rankResults(items).map((i) => i.result.verdict),
    ["compatible", "potential", "not_compatible"],
  );
});
