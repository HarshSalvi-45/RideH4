/**
 * Tests for the equal cost split (Part 14). Run with: npm run test:cost
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { confirmedParticipants, splitEqually } from "./split.ts";

const ok = (total: number, n: number) => {
  const r = splitEqually(total, n);
  assert.ok(r.ok, `expected a split for ${total} / ${n}`);
  return r.split;
};

test("requirements example: ₹600 shared by publisher + 2 passengers = ₹200 each", () => {
  const s = ok(60000, confirmedParticipants(2));
  assert.equal(s.participants, 3);
  assert.equal(s.perParticipantPaise, 20000);
  assert.equal(s.remainderPaise, 0);
});

test("publisher alone pays the whole estimate", () => {
  const s = ok(60000, confirmedParticipants(0));
  assert.equal(s.participants, 1);
  assert.equal(s.perParticipantPaise, 60000);
});

test("uneven amounts round down to the paise; remainder stays with the publisher", () => {
  const s = ok(100000, 3); // ₹1,000 / 3 = ₹333.333…
  assert.equal(s.perParticipantPaise, 33333);
  assert.equal(s.remainderPaise, 1);
  assert.equal(s.publisherPaise, 33334);
  assert.equal(s.perParticipantPaise * (s.participants - 1) + s.publisherPaise, 100000);
});

test("shares always add up exactly to the total", () => {
  for (const total of [0, 1, 99, 100, 101, 33333, 60000, 100000, 112000, 238000, 999999, 1500000]) {
    for (let n = 1; n <= 7; n++) {
      const s = ok(total, n);
      assert.equal(s.perParticipantPaise * (n - 1) + s.publisherPaise, total, `${total} / ${n}`);
      assert.ok(s.remainderPaise >= 0 && s.remainderPaise < n, `remainder ${s.remainderPaise} for ${total} / ${n}`);
      assert.ok(s.perParticipantPaise <= total / n, "nobody pays more than the exact equal share");
    }
  }
});

test("different costs and participant counts", () => {
  const cases: [number, number, number][] = [
    [112000, 2, 56000], // ₹1,120 / 2 = ₹560
    [238000, 4, 59500], // ₹2,380 / 4 = ₹595
    [100000, 7, 14285], // ₹1,000 / 7 = ₹142.857… → ₹142.85
    [50000, 6, 8333], // ₹500 / 6 = ₹83.333… → ₹83.33
    [1, 3, 0], // 1 paise / 3 → 0 each, publisher keeps 1 paise
    [0, 4, 0], // free journey
  ];
  for (const [total, n, each] of cases) assert.equal(ok(total, n).perParticipantPaise, each, `${total} / ${n}`);
});

test("zero or invalid participants are handled safely (no division by zero)", () => {
  for (const n of [0, -1, 1.5, Number.NaN]) {
    const r = splitEqually(60000, n);
    assert.equal(r.ok, false);
  }
});

test("invalid costs are refused", () => {
  for (const total of [-100, 100.5, Number.NaN]) assert.equal(splitEqually(total, 2).ok, false);
});

test("participant count: publisher + confirmed passenger seats, never below 1", () => {
  assert.equal(confirmedParticipants(0), 1);
  assert.equal(confirmedParticipants(3), 4);
  assert.equal(confirmedParticipants(-2), 1);
  assert.equal(confirmedParticipants(Number.NaN), 1);
});

test("estimate updates when participants change", () => {
  const before = ok(90000, confirmedParticipants(2)).perParticipantPaise; // ₹900 / 3 = ₹300
  const after = ok(90000, confirmedParticipants(3)).perParticipantPaise; // ₹900 / 4 = ₹225
  const cancelled = ok(90000, confirmedParticipants(1)).perParticipantPaise; // ₹900 / 2 = ₹450
  assert.deepEqual([before, after, cancelled], [30000, 22500, 45000]);
});
