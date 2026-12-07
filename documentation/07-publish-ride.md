# RideH4 — Publish Ride

**Document:** Part 8: Publish Ride
**Version:** 1.0
**Date:** 6 December 2026

## 1. What was built

| Page | What it does |
|---|---|
| `/publish` | 4-step form: **Route → Details → Cost → Review**, then **Publish journey**. Logged-in members only |
| `/rides/[id]` | Journey details: route timeline with distances and free seats per stretch, date, time, vehicle, seats, cost, description. The publisher also sees requests and **Edit** / **Cancel** |
| `/rides/[id]/edit` | Publisher changes date, time, vehicle, seats, cost or description |

Dashboard rows now link to their journey ("View journey").

## 2. The form

| Field | Rules (checked in the browser, on the server, and in the database) |
|---|---|
| Starting location, final destination | Required; pick from 20 predefined Maharashtra places or type your own; must differ |
| Intermediate stops | 0–6; add, remove, move up/down; no place twice on a route |
| Distances | One per stretch, suggested from approximate coordinates (straight line × 1.2) for known places; editable; required for typed places; total ≤ 2,000 km |
| Departure date | Required; today or later; within 90 days |
| Departure time | Required; later than now if the date is today (India time) |
| Vehicle category | Car or SUV |
| Passenger seats | 1–6 (stepper, can't go outside the range) |
| Estimated total cost (₹) | Required; not negative; up to 2 decimals; at most ₹15/km; suggested ₹10/km |
| Description | Optional; up to 500 characters |

- **Review step:** route timeline, details and cost, each with an **Edit** link back to its step.
- **Draft:** kept in the browser tab, so going away and coming back keeps what was typed.
- **After publishing:** the journey page opens with "Your journey is live".

No maps or live location are used; the places and distances are sample data for the prototype.

## 3. Changing or cancelling (publisher only)

New database function `update_ride` (migration `20261206020000_ride_editing.sql`):

- Only the publisher; only open or full journeys that haven't departed.
- Date and time must be in the future; seats 1–6 and **not fewer than already booked** on any stretch.
- Once passengers are accepted the cost **can go down but not up**.
- The route can't change (passengers joined for particular stretches); cancel and publish again instead.
- Pending requests get new estimates; passengers are **notified** if the date or time changes.

Cancelling uses `cancel_ride` from Part 6: a reason is required; everyone with a request or seat is released and notified.

## 4. Tests

- **Database:** `supabase/tests/database_tests.sql` now has **35 checks** (6 new for editing). All 35 pass on the local Supabase-like database, run twice.
- **Form rules:** 12 checks of the validation rules (same start/end, repeated stop, missing distance, past date, past time today, 91 days ahead, 0 and 7 seats, negative cost, over ₹15/km, paise allowed): all pass.
- **Manual (in the browser):** publish several journeys as different sample members, view them, edit one, cancel one. See the steps given with this part.
