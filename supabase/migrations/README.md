# Migrations

Run these files **one at a time, in this order**, in the Supabase SQL Editor (each file is safe to read; none contains secrets).
Every table has Row Level Security switched on, and the browser can only read data: all changes go through checked database functions.

| Order | File | Project part | What it adds |
|---|---|---|---|
| 1 | `20261206000000_profiles_and_roles.sql` | 5 | `profiles`, roles (member/admin), account status, `is_admin()`, new-user trigger |
| 2 | `20261206010000_rides_requests_notifications.sql` | 6 | `rides`, `ride_stops`, `join_requests`, `ride_participants`, `notifications`, `public_profiles`, core functions |
| 3 | `20261206020000_ride_editing.sql` | 8 | `update_ride` |
| 4 | `20261206030000_search_rides.sql` | 9 | `search_rides` |
| 5 | `20261206040000_publisher_summary.sql` | 10 | `publisher_summary` |
| 6 | `20261206050000_seat_safety.sql` | 13 | Capacity triggers and `ride_seat_summary` (overbooking prevention) |
| 7 | `20261206060000_cost_split.sql` | 14 | `ride_cost_split` |
| 8 | `20261206070000_journey_status_value.sql` | 15 | Adds the `confirmed` status (must run on its own, before file 9) |
| 9 | `20261206070100_journey_status.sql` | 15 | Status transition rules, `confirm_ride`, `reopen_ride`, `complete_ride` |
| 10 | `20261206080000_notifications_history.sql` | 16 | Reopen notifications |
| 11 | `20261206090000_admin_dashboard.sql` | 17 | `admin_actions` log, admin statistics and moderation functions |
| 12 | `20261206100000_security_hardening.sql` | 19 | Visibility checks on helper functions, trigger functions locked down |
| 13 | `20261207090000_map_places.sql` | 21 | `places` (map locations of picked places), `save_place` |
| 14 | `20261207100000_live_location.sql` | 21 | `ride_locations`, `share_ride_location`, `stop_ride_location`, auto-clear on complete/cancel |
| 15 | `20261207110000_payments.sql` | 21 | `payments`, `record_payment_order` / `record_payment_paid` (service role only) |
| 16 | `20261208090000_trust_and_safety.sql` | 22 | Auto-expiry (`expire_stale_journeys`, pg_cron every 15 min), ride OTP (`ride_boarding`, `verify_boarding_code`), ratings (`ride_ratings`, `rate_member`), refund records |

New migrations: add a file with a later timestamp prefix. Never edit a migration that has already been run on a project.
