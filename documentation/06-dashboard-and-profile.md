# RideH4 — User Dashboard and Profile

**Document:** Part 7: User dashboard and profile
**Version:** 1.0
**Date:** 6 December 2026

## 1. Dashboard (`/dashboard`)

| Component | Data source (live from Supabase, as the logged-in user) |
|---|---|
| Welcome with first name and time-of-day greeting | `profiles` |
| Find a ride / Publish a ride shortcuts | links |
| Profile summary (name, email, account, mobile, member since) + Edit profile | `profiles` |
| My upcoming journeys: driving or confirmed passenger, soonest first | `rides`, `ride_participants` |
| My published rides: upcoming, with booked seats and pending request count | `rides`, `join_requests` |
| My join requests: status, stretch, share, publisher's note, **Withdraw** for pending ones | `join_requests`, `rides`, `ride_stops` |
| Ride history: past, completed or cancelled journeys in either role | `rides`, `ride_participants` |
| Notifications: newest 6, unread highlighted, **Mark all read** | `notifications` |
| Header bell with unread count | `notifications` |

Each section loads separately (React Suspense) with its own skeleton, empty state and error message, so one slow or failing section doesn't block the rest. After **Withdraw** or **Mark all read**, the page data is refreshed from the database.

Code: `src/lib/db/dashboard.ts` (queries), `src/components/dashboard/` (sections), `src/lib/dashboard/actions.ts` (actions).

## 2. Profile (`/profile`)

- Editable: **full name** and **mobile number** (validated in the browser and on the server).
- Read-only: email, account type, status, member since.
- Password changes go through the secure "Forgot password" email link.

The database enforces this: users may update only `full_name` and `mobile`, only on their own row. Role, status and email updates are refused.

## 3. Security

- All queries run with the user's own session; Row Level Security decides what is returned.
- Withdraw uses the `withdraw_join_request` database function, which checks that the request is the user's own and still pending.
- No hard-coded data: the old homepage sample cards are the only static content left, and they will be replaced in the Find Ride part.

## 4. Sample past journeys

`supabase/seed/sample_history.sql` adds 3 fictional past journeys (2 completed, 1 cancelled) so Ride history can be demonstrated.

## 5. Test results (local Supabase-like database, as each fictional member)

| Member | Published (upcoming) | Their requests | Upcoming as passenger | History | Requests visible to them | Profiles visible |
|---|---|---|---|---|---|---|
| Aditi | Pune→Nashik, Pune→Ahmednagar | 3 (accepted, accepted, declined) | Pune→Sangli | Pune→Baramati (driver), Pune→Satara (passenger) | 6 = own 3 + 3 on her journeys | 1 (own) |
| Kunal | Pune→Sangli, Pune→Mumbai | 3 (pending, accepted, cancelled) | Pune→Nashik | Pune→Satara (driver), Pune→Lonavala (cancelled) | 7 = own 3 + 4 on his journeys | 1 |
| Neha | Pune→Kolhapur, Satara→Pune | 3 (pending, accepted, accepted) | Pune→Mumbai | Pune→Baramati (passenger), Pune→Lonavala (driver, cancelled) | 5 = own 3 + 2 on her journeys | 1 |

Profile rules: own name and mobile updated ✓; another member's profile 0 rows ✓; changing role or email refused ✓; invalid mobile refused ✓.
