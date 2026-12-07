# 11 · Join request system (Part 12)

How a passenger asks to join part of a journey, how the publisher answers, and how both follow
the request. All request data is stored in Supabase (table `join_requests`) and every change goes
through a database function that checks permissions itself.

## 1. Lifecycle

```
                 request_to_join                respond_to_join_request (accept)
  (passenger) ─────────────────▶ PENDING ─────────────────────────────────▶ ACCEPTED ─▶ seat reserved
                                   │  │                                     (ride_participants row,
                                   │  │ respond_to_join_request (decline)    agreed share = max to pay)
                                   │  └────────────────────────────────▶ REJECTED
                                   │ withdraw_join_request (passenger)
                                   └────────────────────────────────────▶ WITHDRAWN

  Journey cancelled by the publisher → open requests become CANCELLED.
  An accepted passenger gives up the seat with cancel_participation (not withdraw).
```

Every step creates a notification for the other person (`request_received`, `request_accepted`,
`request_rejected`, `request_withdrawn`), linking to `/requests`.

## 2. Where it is in the app

| Who | Where | What they can do |
| --- | --- | --- |
| Passenger | Journey page `/rides/[id]` | Choose their part and seats, add a message (≤ 200 chars), send the request |
| Passenger | `/requests?tab=sent` ("Requests I sent") | See status (Pending / Accepted / Rejected / Withdrawn / Cancelled), the publisher's note, the share; withdraw a pending request |
| Publisher | `/requests` ("Requests for my journeys") | See requests grouped by journey with the passenger's display name, part, seats, message and share; **Accept** or **Decline** with an optional note (≤ 200 chars) |
| Publisher | Journey page (own journey) | Same Accept / Decline buttons in the "Requests to join" card |
| Both | Dashboard and notifications | Summary and links |

"Requests" is in the header for logged-in members. `/requests` is a protected route (middleware).
If seats have run out on any stretch of a pending request, Accept is disabled and the stretch is named.

## 3. Rules and where they are enforced

| Rule | Enforced by |
| --- | --- |
| Only logged-in, active members can request | `request_to_join` (`_require_active_user`), execute revoked from `anon` |
| No request on your own journey | `request_to_join` |
| **No duplicates:** one pending or accepted request per passenger per journey | `request_to_join` check **and** unique partial index `join_requests_one_active` (safe even if two requests arrive at once) |
| Pickup before drop-off, seats free on every stretch | `request_to_join`, rechecked at accept time |
| Only the journey's publisher can accept or decline | `respond_to_join_request` compares `rides.publisher_id` with `auth.uid()` |
| Only pending requests can be answered | `respond_to_join_request` (row locked `for update`) |
| No overbooking when two accepts happen together | ride row locked `for update` before the seat check |
| Only the passenger can withdraw, and only while pending | `withdraw_join_request` |
| Nobody can insert/update/delete requests directly | table privileges: `authenticated` has `select` only; RLS |
| Passengers see only their own requests; publishers only those on their journeys; admins all | RLS select policies |
| Publisher sees display names only, never email or phone | `public_profiles` view |
| Money values are never taken from the browser | share calculated by `estimate_contribution` in the database |

The browser sends only ids, the decision (accept/decline) and the optional note. Server actions
(`src/lib/rides/join-actions.ts`) validate the format, then call the database function as the
logged-in user. The service-role key is not used.

## 4. Files

| File | Purpose |
| --- | --- |
| `supabase/migrations/20261206010000_rides_requests_notifications.sql` | Table, index, functions, RLS (from Part 6, unchanged) |
| `src/lib/db/requests.ts` | `listIncomingRequests`, `listSentRequests`, `countPendingIncoming` |
| `src/lib/rides/join-actions.ts` | `requestToJoinAction`, `withdrawFromRideAction`, `cancelSeatAction`, **`respondToRequestAction`** |
| `src/components/requests/RespondForm.tsx` | Accept / Decline with optional note |
| `src/app/requests/page.tsx` | Join Requests page with two tabs |
| `src/app/rides/[id]/page.tsx` | Accept / Decline on the publisher's journey page |

## 5. Tests

`supabase/tests/database_tests.sql` tests 10–21 and **47–63** cover the full lifecycle, run against
the live Supabase database (64 / 64 passing on 6 Dec 2026):

47 submit (pending, publisher notified) · 48 passenger sees status · 49 publisher sees request ·
50 another member can't see or withdraw it · 51 passenger can't accept own request · 52 visitor
can't request · 53 direct insert blocked · 54 decline with note (passenger notified) · 55 answered
request can't be answered again · 56 new request allowed after a decline · 57 duplicate while
pending refused · 58 accept (seats reserved on the passenger's stretches only, notified) ·
59 duplicate after acceptance refused · 60 accepted request can't be withdrawn · 61 withdrawn
request can't be accepted · 62 too many seats refused · 63 note over 200 characters refused.

Also checked by hand in the browser with the sample accounts: Aditi's request → Neha accepted it
with a note on `/requests` → Aditi saw "Accepted", the note and her share.
