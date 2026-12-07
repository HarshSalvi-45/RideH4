# 14 · Journey status and management (Part 15)

## 1. Two separate status lists

| | Stored in | Values |
| --- | --- | --- |
| **Journey status** | `rides.status` (type `ride_status`) | Published (`open`), Full (`full`), Confirmed (`confirmed`), Completed (`completed`), Cancelled (`cancelled`) |
| **Request status** | `join_requests.status` (type `request_status`) | Pending, Accepted, Rejected, Withdrawn, Cancelled, Expired |

They are different database types and are changed by different functions, so a request status
never changes a journey's status by itself. (`started` and `expired` exist in `ride_status` from
Part 6 but nothing sets them any more; the status rules refuse changes into them.)

## 2. Allowed changes

```
                 automatic (seats)
   Published  ⇄  Full
      │  ▲         │
      │  └─reopen──┤          reopen goes back to Published, or Full if no seat is free
      ▼            ▼
      Confirmed ◄──┘ confirm (publisher, before departure)
      │
      ├──► Completed   complete (publisher, only after the departure time)
      └──► Cancelled   cancel (publisher, with a reason)

   Published / Full can also go straight to Completed (after departure) or Cancelled.
   Completed and Cancelled are final.
```

| From → To | Who / how | Rule |
| --- | --- | --- |
| Published ⇄ Full | Automatic when seats are taken or given back (`_refresh_ride_availability`) | Full = no stretch has a free seat |
| Published / Full → Confirmed | Publisher, `confirm_ride()` | Before departure. Pending requests are declined with a note; confirmed passengers are notified |
| Confirmed → Published / Full | Publisher, `reopen_ride()` | Before departure |
| Published / Full / Confirmed → Completed | Publisher, `complete_ride()` | Only after the departure time. Pending requests expire; passengers keep the journey in their history and are notified |
| Published / Full / Confirmed → Cancelled | Publisher, `cancel_ride()` | Reason of 3–200 characters; everyone with a request or seat is released and notified |
| Anything else | – | Refused: "A journey can't go from X to Y." |

## 3. Where the rules are enforced (server-side)

1. **Trigger `rides_status_guard`** (`_guard_ride_status`) on `rides.status`: the single list of
   allowed transitions, including the time rules. It runs for every update, even one made directly
   in the Supabase dashboard, so invalid jumps are impossible.
2. **Functions** `confirm_ride`, `reopen_ride`, `complete_ride`, `cancel_ride` lock the journey row
   and check the caller is its publisher (`_lock_own_ride`). Passengers and visitors are refused
   ("Only the publisher can change the status of this journey."), and visitors can't call them at all.
3. **Table privileges**: members and visitors can only read `rides`; the status column can't be
   written through the API.
4. **Joining rules**: `request_to_join` and `respond_to_join_request` accept passengers only while
   the journey is Published. Full: "This journey is full…"; Confirmed: "The publisher has confirmed
   this journey and isn't taking more requests."
5. **Visibility**: visitors and search only see Published and Full journeys, so cancelled, confirmed
   and completed journeys never appear as available. The publisher and anyone who requested a seat
   can still open the journey and see its latest status.

Migrations: `20261206070000_journey_status_value.sql` (adds `confirmed`; run first on its own) and
`20261206070100_journey_status.sql` (trigger, functions, updated request/cancel functions, new
notification types `ride_confirmed`, `ride_reopened`, `ride_completed`).

## 4. In the app

| Where | What |
| --- | --- |
| Status badge (`StatusChip`) | Published, Full, Confirmed, Completed, Cancelled, each with an icon and text, never colour alone |
| Journey page → **Journey status** card (`JourneyStatusTimeline`) | Published → Confirmed → Completed timeline, Full on the first step, Cancelled ends the line, plus a one-line explanation |
| Journey page → **Manage journey** (publisher only, `StatusActions`) | **Confirm journey** (tells you how many pending requests will be declined), **Reopen for requests**, **Mark as completed** (only after departure), Edit (Published/Full only), Cancel |
| Journey page (passenger) | Latest status; can give up a seat on a Published, Full or Confirmed journey before departure |
| Dashboard → My upcoming journeys | Includes Confirmed journeys |
| Dashboard → Ride history + **/history** page | Completed, cancelled and past journeys the user published or travelled on |
| Find Ride matching | Confirmed journeys are "Not compatible: the publisher has confirmed this journey" |

Server action: `changeRideStatusAction` in `src/lib/rides/actions.ts` → `changeRideStatus` in
`src/lib/db/rides.ts`. The browser sends only the journey id and the action name.

## 5. Tests

**Database tests 86–104** (`supabase/tests/database_tests.sql`), on the live Supabase project,
6 Dec 2026, 19/19 (plus setup check):
86 new journey is Published · 87 a passenger can't confirm · 88 visitor can't call status
functions; members can't update the column · 89 Published → Confirmed (pending declined, passenger
notified) · 90 Confirmed takes no requests and isn't visible to visitors or search · 91 a passenger
sees the latest status of a journey they joined · 92 Confirmed → Completed refused before
departure · 93 Confirmed → Published (reopened, takes requests) · 94 Published → Full automatically;
Full takes no more participants · 95 Full → Confirmed → reopened returns to Full · 96 Full →
Published when a seat is given back · 97 seat given up on a Confirmed journey is freed, status stays
Confirmed · 98 Confirmed → Cancelled · 99 Cancelled is final (4 actions and a direct change refused)
· 100 Published → Confirmed refused after departure · 101 Published → Completed after departure
(publisher only; pending request expires; passenger notified) · 102 Completed is final · 103 invalid
jumps (Published → Completed before departure, → Started, → Expired) refused even for direct changes
· 104 journey and request statuses are separate types.

The full suite (105 tests) also passes on the local PostgreSQL copy, as does the simultaneous-seat
test (`concurrency_test.sh`). Tests 20, 68 and 73 now also accept the clearer "This journey is full"
message.

**Matching unit test:** a confirmed journey is not compatible (`npm run test:matching`, 20/20).

**Browser check (6 Dec 2026):** as Kunal, confirmed his Pune → Mumbai journey (badge, timeline
and buttons changed), reopened it (back to Published), and opened /history
(completed and cancelled journeys listed). As Aditi (passenger) the journey page shows the status
and timeline but no management buttons.
