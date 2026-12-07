# 19 · Database schema

RideH4 uses **Supabase (PostgreSQL 15+)**. The schema is built by the 12 files in `supabase/migrations/`; a single-file copy is in
`supabase/schema_snapshot.sql` (reference only). Money is stored in **integer paise** (₹1 = 100 paise) to avoid rounding errors.

## 1. Entity–relationship overview

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1 account = 1 profile"
    PROFILES ||--o{ RIDES : publishes
    RIDES ||--o{ RIDE_STOPS : "has stops (in order)"
    RIDES ||--o{ JOIN_REQUESTS : receives
    PROFILES ||--o{ JOIN_REQUESTS : sends
    JOIN_REQUESTS ||--o| RIDE_PARTICIPANTS : "accepted request becomes a seat"
    RIDES ||--o{ RIDE_PARTICIPANTS : carries
    PROFILES ||--o{ RIDE_PARTICIPANTS : "travels as"
    PROFILES ||--o{ NOTIFICATIONS : receives
    RIDES o|--o{ NOTIFICATIONS : "about (optional)"
    PROFILES ||--o{ ADMIN_ACTIONS : "admin performs"
```

## 2. Tables

| Table | Purpose | Key columns |
|---|---|---|
| `profiles` | One row per account (created automatically at sign-up) | `id` (= auth user id), `full_name`, `email`, `mobile`, `role` (member/admin), `status` (active/suspended) |
| `rides` | A published journey | `publisher_id`, `origin`, `destination`, `departure_date`, `departure_time`, `vehicle_category`, `total_seats`, `available_seats`, `total_distance_km`, `estimated_total_cost_paise`, `status`, `description`, `cancel_reason` |
| `ride_stops` | Intermediate destinations, in order | `ride_id`, `stop_order` (1, 2 …), `place_name`, `km_from_origin`, `planned_time` |
| `join_requests` | A passenger's request for part of a route | `ride_id`, `passenger_id`, `pickup_index`, `dropoff_index`, `seats_requested` (1–4), `message`, `status`, `estimated_contribution_paise`, `response_note` |
| `ride_participants` | A confirmed seat (created when a request is accepted) | `ride_id`, `passenger_id`, `join_request_id`, `pickup_index`, `dropoff_index`, `seats`, `agreed_contribution_paise`, `status` |
| `notifications` | In-app notifications | `user_id`, `type`, `title`, `body`, `link`, `ride_id`, `is_read`, `read_at` |
| `admin_actions` | Administrator moderation log | `admin_id`, `action`, `target_type`, `target_id`, `summary`, `reason` |

**Route positions:** 0 = origin, 1…n = stops in order, n+1 = destination. A passenger's part is `pickup_index` → `dropoff_index`;
seats are counted on each stretch between two consecutive positions.

**View:** `public_profiles` shows only `id`, `display_name` (first name + last initial, e.g. "Aditi S.") and `created_at`, so other
members never see emails or phone numbers.

## 3. Status values (enums)
| Type | Values |
|---|---|
| `ride_status` | `open` (shown as **Published**), `full`, `confirmed`, `completed`, `cancelled` (`started`, `expired` reserved) |
| `request_status` | `pending`, `accepted`, `rejected`, `withdrawn`, `cancelled`, `expired` |
| `participant_status` | `confirmed`, `cancelled` |
| `account_role` / `account_status` | `member`, `admin` / `active`, `suspended` |
| `vehicle_category` | `car`, `suv` |

## 4. Relationships and integrity
- **11 foreign keys.** Deleting an account deletes its journeys, requests, seats and notifications (cascade); notifications keep existing if their journey is deleted (`ride_id` set to null).
- **Check constraints** (examples): 1–6 seats offered, 1–4 seats per request, pickup before drop-off, up to 6 stops, origin different from destination, cost at most ₹15 per km, distance up to 2,000 km, Indian mobile format (10 digits starting 6–9), text length limits. (A cancel reason is required by the cancel functions.)
- **Unique rules:** one active (pending/accepted) request per passenger per journey; one confirmed seat row per passenger per journey; one seat row per request; stop order unique within a journey.
- **Triggers:** `rides_status_guard` (allowed status changes only), `ride_participants_capacity_guard` (locks the journey row and refuses overbooking on any stretch), `ride_participants_refresh_availability` (keeps `available_seats` and open/full in step), `rides_total_seats_guard` (seats cannot drop below those booked), `*_set_updated_at`.

## 5. Security model
1. **Row Level Security is on for every table.** Read rules:
   - Journeys: anyone sees published/full journeys of active members; publishers see their own; passengers see journeys they requested; admins see all.
   - Requests and seats: the passenger and that journey's publisher (and admins).
   - Profiles: only your own (admins: all). Notifications: only your own. Admin log: admins only.
2. **No direct writes from the browser.** Visitors and members have `SELECT` only (plus updating their own `full_name`/`mobile`).
   Every change goes through a **database function** that checks who is calling (`auth.uid()`), checks the rules and locks the rows it changes.
3. **Roles come from the database**, never from the browser. Nobody can make themselves an administrator.
4. All `security definer` functions fix `search_path`, and internal/trigger functions cannot be called directly.

## 6. Database functions (called by the app)
| Area | Functions |
|---|---|
| Journeys | `publish_ride`, `update_ride`, `cancel_ride`, `confirm_ride`, `reopen_ride`, `complete_ride` |
| Search and matching data | `search_rides`, `ride_segment_seats`, `estimate_contribution`, `publisher_summary` |
| Requests and seats | `request_to_join`, `withdraw_join_request`, `respond_to_join_request`, `cancel_participation`, `ride_seat_summary` |
| Cost | `ride_cost_split` (equal split), `estimate_contribution` (distance-based share) |
| Notifications | `mark_notifications_read` |
| Administrator | `admin_stats`, `admin_recent_activity`, `admin_set_user_status`, `admin_remove_ride`, `admin_clear_ride_description`, `admin_clear_request_message` |
| Helpers | `is_admin`, `is_ride_publisher`, `has_requested_ride` |

Feature-level details: `documentation/05-database.md`, `12-seat-management.md`, `13-cost-splitting.md`, `14-journey-status.md`, `16-admin-dashboard.md`.
