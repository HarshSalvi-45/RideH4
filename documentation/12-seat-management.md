# 12 · Seat availability and overbooking prevention (Part 13)

Seats are managed entirely in PostgreSQL. The browser and the Next.js server never add or subtract
seats: they call database functions, and the database decides, inside a transaction, whether a
seat can be given. Frontend checks (disabled buttons, warnings) are only for a friendly experience.

## 1. How seats are counted

A journey has positions `0` (start) … `n+1` (destination). Each pair of neighbouring positions is
a **stretch**. A passenger travelling from position *p* to *d* occupies a seat on stretches
*p … d−1* only, so one physical seat can be used by different passengers on different stretches
(Pune → Satara, then Satara → Karad).

| Number | Meaning | Where it comes from |
| --- | --- | --- |
| Total seats | Seats the publisher offers (1–6) | `rides.total_seats` |
| Occupied on a stretch | Sum of seats of **confirmed** passengers riding that stretch | `ride_segment_seats()` |
| Free on a stretch | Total − occupied on that stretch | `ride_segment_seats()` |
| Occupied (shown) | Occupied on the busiest stretch | `ride_seat_summary()` |
| Remaining (shown) | Free on every stretch (smallest free) = could ride the whole route | `ride_seat_summary()`, also stored as `rides.available_seats` |

**Only confirmed passengers (`ride_participants.status = 'confirmed'`) occupy seats.** Pending,
rejected, withdrawn and cancelled requests never count. `rides.available_seats` is never changed by
+1 / −1: it is recalculated from the confirmed bookings each time (`_refresh_ride_availability`),
so it can't drift and an acceptance can't be counted twice.

## 2. The protections, layer by layer

| Requirement | How it's guaranteed |
| --- | --- |
| Display total / occupied / remaining | `ride_seat_summary()` → Seats card on the journey page (`SeatSummary.tsx`) with a per-stretch table |
| Update seats after acceptance | `respond_to_join_request` inserts the `ride_participants` row; trigger `ride_participants_refresh_availability` recalculates `available_seats` and open/full |
| Restore seats after cancellation | `cancel_participation` (passenger, before the journey starts) marks the seat cancelled; the same trigger recalculates; full → open |
| No negative / no more than total | Check constraint `rides_available_seats_range` (`available_seats between 0 and total_seats`); recalculation clamps with `greatest(0, least(total, …))` |
| No overbooking | (1) every seat-changing function locks the journey row (`select … for update`) before checking seats; (2) **trigger `ride_participants_capacity_guard`** re-checks every stretch on every insert/update of a confirmed seat and raises *"Overbooking prevented"* |
| No duplicate acceptance | Request row locked `for update` and must still be `pending`; `ride_participants.join_request_id` is **unique**; only one confirmed seat per passenger per journey (unique index) |
| Total seats can't drop below booked | `update_ride` check + trigger `rides_total_seats_guard` |
| Pending requests don't hold seats | Seat functions count only `ride_participants` with status `confirmed` |
| Seats are re-checked at acceptance time | Free seats can change after a request is sent; `respond_to_join_request` checks again under the lock |

### Why the lock prevents two people taking the last seat

```
Transaction A (accept Aditi)            Transaction B (accept Neha)
select … from rides where id = R
  for update            ← gets the lock
                                        select … from rides where id = R
                                          for update   ← waits here
check seats: 1 free ✓
insert ride_participants
commit                  → lock released
                                        (continues) check seats: 0 free ✗
                                        raise "Not enough seats on Pune → Satara"
```

PostgreSQL row locks make the "check then reserve" step happen one transaction at a time for each
journey. Different journeys don't block each other. The capacity trigger takes the same lock, so
even an insert that bypasses the functions (for example, someone editing the table in the
Supabase dashboard) is checked the same way.

## 3. Database objects (migration `20261206050000_seat_safety.sql`)

| Object | Type | Purpose |
| --- | --- | --- |
| `_guard_ride_capacity()` + `ride_participants_capacity_guard` | BEFORE INSERT/UPDATE trigger | Locks the journey, rejects a confirmed seat that doesn't fit on every stretch |
| `_after_participant_change()` + `ride_participants_refresh_availability` | AFTER INSERT/UPDATE/DELETE trigger | Recalculates `available_seats` and open/full |
| `_guard_total_seats()` + `rides_total_seats_guard` | BEFORE UPDATE OF total_seats trigger | Total seats ≥ busiest stretch |
| `ride_seat_summary(ride)` | Read function (anon + authenticated) | Total, occupied, remaining, most free on a stretch, confirmed passengers. Open/full journeys for everyone; other journeys only for their publisher, passengers or admin |

From Part 6 (unchanged): `ride_segment_seats`, `_refresh_ride_availability`, `request_to_join`,
`respond_to_join_request`, `cancel_participation`, `cancel_ride`, check constraint
`rides_available_seats_range`, unique `ride_participants.join_request_id`, unique index
`ride_participants_one_confirmed`.

## 4. Tests

### a) Rules (`supabase/tests/database_tests.sql`, tests 64–78)

64 pending request occupies nothing · 65 rejected request occupies nothing · 66 accepting the last
seat → available 0, journey full · 67 accepting twice → one seat row, counted once · 68 no request
for a taken seat · 69 direct insert that would overbook is blocked by the trigger · 70 available
seats can't be −1 or above total · 71 cancelling restores the seat, journey open again ·
72 cancelling twice can't create an extra seat · 73 capacity 2: 2 seats accepted, a further accept
refused and the request stays pending · 74 capacity 3: 2 + 1 seats, third passenger refused ·
75 total seats can't go below booked (function and direct update) · 76 capacity 6: 4 + 2 fills it
exactly · 77 capacity 1 with a stop: one seat used by two passengers on different stretches, a whole-
route request refused · 78 whole-database check: no stretch over capacity, every stored
`available_seats` matches the bookings.

Result on the live Supabase database (6 Dec 2026): **79 / 79 passed** (all tests 01–78).

### b) Truly simultaneous requests (`supabase/tests/concurrency_test.sh`)

Opens separate PostgreSQL sessions that all start at the same instant:

| Scenario | Expected | Result (20 rounds each) |
| --- | --- | --- |
| A. Capacity 1, three accepts at once | exactly 1 accepted, journey full | 20/20 |
| B. One request accepted 8 times at once | 1 success, 1 seat row, available 3 → 2 | 20/20 |
| C. Capacity 2, three 1-seat accepts at once | exactly 2 accepted | 20/20 |
| D. Capacity 3, two 2-seat accepts at once | exactly 1 accepted (2 of 3 booked) | 20/20 |
| E. One passenger sends 6 requests at once | 1 pending request stored | 20/20 |
| F. Three direct table inserts for 1 seat at once (no functions) | trigger lets exactly 1 in | 20/20 |

**120 / 120 checks passed** on a local PostgreSQL 16 copy of the schema. As a control, scenario F
was run once with the capacity trigger switched off: all 3 inserts went in and a 1-seat journey had
3 passengers. With the trigger on, that can't happen.

### c) Simultaneous requests on the live project (`npm run test:seats`)

`scripts/test-seat-concurrency.mjs` logs in as the sample members through the normal Supabase API
(anon key) and sends simultaneous calls: last seat (A), duplicate accept (B), 2 + 2 on 3 seats (C),
duplicate requests (D) and double cancel (E), 3 rounds by default. The service-role key is used only
to delete its own test journeys afterwards. Needs `.env.local` and the sample accounts.
On Windows you can also double-click `scripts/run-seat-test.bat`.

Result on the live Supabase project (6 Dec 2026): **15 / 15 passed**. In every round only one of two
simultaneous accepts got the last seat, eight simultaneous accepts of one request reserved one seat,
two 2-seat accepts on 3 seats let only one in, six simultaneous requests stored one, and two
simultaneous cancels gave back exactly one seat.

## 5. Limitations

- Seats are counted per stretch from the stops the publisher entered; a passenger picked up between
  two stops isn't modelled.
- A passenger can hold only one confirmed booking per journey (more seats are requested in that one
  booking, up to 4).
- Cancelling is allowed only before the journey starts (status open or full); after that seats are
  not given back.
- Locks are per journey, which is fine at prototype scale; very busy journeys would queue briefly.
