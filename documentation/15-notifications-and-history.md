# 15 · Notifications and ride history (Part 16)

## 1. Notifications (in-app only)

RideH4 has **no SMS, email or push** notifications. Each event writes one row to
`public.notifications` for each affected user, inside the same database transaction as the
change itself, using `public._notify()`. If the change fails, no notification is created.

| Part 16 event | `type` | Who receives it | Created by |
| --- | --- | --- | --- |
| 1. New join request | `request_received` | the publisher | `request_to_join` |
| 2. Join request accepted | `request_accepted` | the passenger | `respond_to_join_request` |
| 3. Join request rejected | `request_rejected` | the passenger | `respond_to_join_request`, and `confirm_ride` (list closed) |
| 4. Journey cancelled | `ride_cancelled` | everyone with a pending request or a seat | `cancel_ride` |
| 5. Journey status updated | `ride_confirmed`, `ride_reopened`, `ride_completed`, `ride_updated` (date/time changed) | passengers with a seat (pending requesters for a time change) | `confirm_ride`, `reopen_ride` (added in Part 16), `complete_ride`, `update_ride` |
| 6. Passenger participation updated | `participant_cancelled`, `request_withdrawn` | the publisher | `cancel_participation`, `withdraw_join_request` |

Each notification stores a title, a plain-language body, `created_at` (timestamp), `is_read`,
`read_at`, `ride_id` (the journey it's about) and a `link`.

### Who can see and change what

| Rule | Enforced by |
| --- | --- |
| A user reads only their own notifications | RLS policy "Users can read their own notifications" (`user_id = auth.uid()`) |
| Visitors read none | no grant for `anon` on `notifications` |
| Nobody inserts, edits or deletes notifications through the API | `authenticated` has `select` only; rows are created only by the database functions above |
| Mark as read affects only your own notifications | `mark_notifications_read(ids)` updates `where user_id = auth.uid()`; other people's ids are ignored |

### Screens

- **Bell in the header**: unread count, links to **/notifications**.
- **/notifications**: All / Unread tabs; each item shows a **New** label if unread, title, message,
  **timestamp** ("4 hours ago · 6 Dec 2026, 4:34 pm"), **View journey** (link to `/rides/<id>`),
  a link to Requests or History where relevant, and **Mark as read**; **Mark all read** at the top.
- **Dashboard → Notifications**: the latest 6, with **See all**.

Files: `src/app/notifications/page.tsx`, `listNotifications` / `markNotificationsRead` in
`src/lib/db/notifications.ts`, `markNotificationReadAction` / `markAllReadAction` in
`src/lib/dashboard/actions.ts`, `MarkReadButton` / `MarkAllReadButton` in
`src/components/dashboard/ActionButtons.tsx`.

## 2. Ride history

**/history** lists every journey the user **published** or **had a seat on**, newest first, read
from Supabase with the user's own session (`getMyFullHistory` in `src/lib/db/dashboard.ts`).

Filters: **All · Published · Joined · Completed · Cancelled** (with counts).

Each entry shows:

| Field | Source |
| --- | --- |
| Journey date and time | `rides.departure_date`, `departure_time` |
| Route (with the passenger's part highlighted) | `rides` + `ride_stops` |
| Role | Publisher ("You're driving") or Passenger |
| Journey status badge | `rides.status` (or Cancelled if the passenger gave up the seat) |
| Participation status | e.g. "You're the publisher", "You drove this journey", "Seat confirmed", "You travelled on this journey", "You gave up your seat", "Journey cancelled by the publisher" |
| Estimated contribution | Passenger: their agreed share (`ride_participants.agreed_contribution_paise`). Publisher: their equal share of the trip cost (Part 14 rule). Shown as "(not due)" for cancelled journeys or seats |
| Link | View journey |

Permissions: rides are visible to their publisher and to anyone who requested a seat (RLS), and
`ride_participants` rows only to the passenger, the journey's publisher and admins. So a user's
history never includes other people's journeys or bookings.

The dashboard's "Ride history" section shows the latest past, completed and cancelled journeys,
with **See all** linking to /history.

## 3. Tests

**Database tests 105–117** (`supabase/tests/database_tests.sql`), run on the live Supabase project
on 6 Dec 2026 (14 rows including setup, all passing after test 116 was corrected to ignore journeys
the viewer publishes):

105 new join request → the publisher only, one per request · 106 accepted → that passenger ·
107 rejected → that passenger · 108 status updated (confirmed, reopened) → passengers with a seat
only · 109 participation updated (seat given up) → the publisher · 110 journey cancelled → each
passenger and requester once, nobody else · 111 users read only their own notifications; visitors
none · 112 mark one as read (own only; someone else's untouched) · 113 mark as read leaves no unread
(on the test journey) · 114 notifications can't be created or changed directly · 115 passenger's
history keeps a cancelled journey with participation status and contribution · 116 publisher sees
their cancelled journey; another member can't see someone's participation on journeys they don't
publish · 117 completing a journey updates the passenger's history and notifies them.

Full suite on the local PostgreSQL copy: **118 / 118 passed**.

**Browser check (6 Dec 2026, as Aditi):** /notifications listed 6 unread with timestamps and
journey links; "Mark as read" on one changed it to read and the header count went from 6 to 5.
/history showed All 7 · Published 4 · Joined 3 · Completed 2 · Cancelled 1, with role,
participation status and estimated share on each entry.
