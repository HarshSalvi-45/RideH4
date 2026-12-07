# RideH4 — Database Design and Supabase Integration

**Document:** Part 6: Database design and Supabase integration
**Version:** 1.0
**Date:** 6 December 2026

---

## 1. Files

| File | Purpose |
|---|---|
| `supabase/migrations/20261206000000_profiles_and_roles.sql` | Part 5: profiles, roles, status (already applied) |
| `supabase/migrations/20261206010000_rides_requests_notifications.sql` | Part 6: rides, stops, requests, participants, notifications, security rules, functions |
| `supabase/seed/sample_rides.sql` | Fictional sample journeys and requests |
| `supabase/tests/database_tests.sql` | 29 automated checks of permissions and rules |
| `src/lib/db/rides.ts`, `src/lib/db/notifications.ts` | Server-only code the app uses to read and change data |
| `src/types/db.ts` | TypeScript types for the tables |

## 2. Tables

```
auth.users (Supabase Auth: passwords)
   │ 1:1
profiles ───────────────┬─────────────────────┬──────────────────┐
   │ 1:n (publisher)     │ 1:n (passenger)      │ 1:n (passenger)   │ 1:n
rides ──1:n── ride_stops │                      │                   │
   │ 1:n                 │                      │                   │
   ├──────── join_requests ◄────────────────────┘                   │
   │ 1:n          │ 1:1                                              │
   └──────── ride_participants                                      │
   └──(optional)── notifications ◄──────────────────────────────────┘
```

| Table | Key columns | Notes |
|---|---|---|
| **profiles** | id (= auth user), full_name, email, mobile, role, status, created_at | From Part 5 |
| **rides** | id, publisher_id → profiles, origin, destination, departure_date, departure_time, vehicle_category, total_seats, available_seats, total_distance_km, estimated_total_cost_paise, status, description, created_at | available_seats = seats free on every stretch; kept up to date by the database |
| **ride_stops** | id, ride_id → rides, stop_order (1–6), place_name, km_from_origin, planned_time | Intermediate stops in order. Origin and destination are on rides |
| **join_requests** | id, ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, message, status, estimated_contribution_paise, created_at, updated_at, responded_at | Positions: 0 = origin, 1…n = stops, n+1 = destination |
| **ride_participants** | id, ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats, agreed_contribution_paise, status, joined_at | Created only when a request is accepted |
| **notifications** | id, user_id, type, title, body, link, ride_id, is_read, created_at, read_at | In-app only |

Also: **public_profiles** (a view) gives display names like "Aditi S.", never email or mobile.

### Constraints (examples)
- Seats 1–6 per journey, 1–4 per request; available seats between 0 and total.
- Start and destination must differ; each place appears once per route; stops in km order.
- Cost at most ₹15 per km; all money in integer paise and never negative.
- Pickup must come before drop-off.
- One active request (pending or accepted) per passenger per journey; one confirmed seat booking per passenger per journey.
- Foreign keys cascade: deleting an account removes its journeys and requests.

### Indexes
Journey search (status, date, time), origin and destination names, publisher's journeys, requests by journey and by passenger, the unread notifications list, and the uniqueness rules above.

## 3. Who can do what

All tables have Row Level Security switched on. **The browser cannot insert, update or delete in any of these tables.** Every change goes through a database function that checks the caller and the rules in one transaction.

| | Visitor | Member | Publisher (own journey) | Administrator |
|---|---|---|---|---|
| Read open/full journeys and stops | ✓ | ✓ | ✓ | ✓ |
| Read own journeys in any status | | ✓ | ✓ | all |
| Read requests | | own | for own journeys | all |
| Read participants | | own | for own journeys | all |
| Read notifications | | own | own | own only |
| Read other people's email/mobile | | | | ✓ |
| Publish a journey (`publish_ride`) | | ✓ | | |
| Request to join (`request_to_join`) | | ✓ (not own journey) | | |
| Accept/decline (`respond_to_join_request`) | | | ✓ | |
| Withdraw request / cancel seat | | own | | |
| Cancel journey (`cancel_ride`) | | | ✓ | |

### Database functions

| Function | What it checks |
|---|---|
| `publish_ride` | Logged in and active; future date (India time), ≤ 90 days ahead; 1–6 seats; ≤ ₹15/km; ≤ 6 stops, in order, no repeats |
| `request_to_join` | Journey open, not departed, not your own; no active request already; pickup before drop-off; enough free seats on every stretch; works out the estimated share |
| `respond_to_join_request` | Caller is the publisher; request still pending; **locks the journey** so two accepts can't overbook; seats free on every stretch; fixes the agreed share |
| `withdraw_join_request` | Your request, still pending |
| `cancel_participation` | You have a confirmed seat; journey not started; frees the seat |
| `cancel_ride` | Publisher only; upcoming journey; reason required; releases everyone and notifies them |
| `mark_notifications_read` | Only your own notifications |
| `estimate_contribution`, `ride_segment_seats` | Read-only calculations (also used by visitors) |

Helper functions starting with `_` cannot be called from the app at all.

### Cost estimate (requirements section 6.4)
Each stretch costs `total cost × stretch km ÷ total km`. That is shared equally by everyone in the car on the stretch: the publisher, confirmed passengers and the new passenger. Amounts round down to the paisa, and leftovers stay with the publisher. The share at acceptance is the most the passenger pays.
Checked: Pune → Sangli (₹2,380) with one passenger to Satara gives ₹1,003.33 for a passenger riding the whole way.

## 4. Apply it to your Supabase project

The migrations have **not** been run on your cloud database until you do these steps. Each file is opened in Notepad, then copied and pasted into Supabase's SQL Editor:

1. **SQL Editor → New query** → paste `supabase/migrations/20261206010000_rides_requests_notifications.sql` → **Run** → "Success. No rows returned".
2. **New query** → paste `supabase/seed/sample_rides.sql` → **Run** → a table of 6 sample journeys.
3. **New query** → paste `supabase/tests/database_tests.sql` → **Run** → 29 rows, all `passed = true`.
4. Open `http://localhost:3000/api/health` → `"database":"ok"` and `"publicJourneys":6`.

## 5. Test results before delivery

The migrations, sample data and tests were run on a local PostgreSQL 16 database set up with Supabase's roles (`anon`, `authenticated`, `service_role`), `auth.uid()` and default privileges:

- Part 5 + Part 6 migrations: applied without errors.
- Sample data: 6 journeys, 6 requests (3 accepted, 2 pending, 1 declined); running it twice is safe.
- Database tests: **29 / 29 passed**, run twice, with and without sample data; test data cleaned up afterwards.

Applied to the RideH4 Supabase project on 6 December 2026: migration run, sample data loaded, **29 / 29 tests passed in the cloud**, and `/api/health` reports `database: ok` with 6 public journeys.

## 6. Limitations
- Places are free text checked for length and duplicates. Distances are supplied when publishing and limited to sensible ranges. A managed place and distance table (requirement FR-D4) can be added in the admin part.
- Journeys past their departure are not automatically marked expired yet. Searches filter them by date.
- Payment status ("marked paid") will be added with the history part.
