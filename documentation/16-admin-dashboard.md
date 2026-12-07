# 16 · Admin dashboard and basic safety controls (Part 17)

A small, protected administrator area for the demonstration. It is not an enterprise console:
one controlled administrator account, a few numbers, lists, and four moderation actions.

## Who is an administrator
- `profiles.role = 'admin'` **and** `status = 'active'` (database function `is_admin()`).
- The only administrator is `admin@rideh4.example`, created by `npm run seed:users` (service role).
- There is no way to become an administrator from the app:
  - registration ignores any role sent by the browser (`handle_new_user`),
  - members may update only `full_name` and `mobile` (column grants), so `update profiles set role = 'admin'` fails with *permission denied*,
  - no admin function can change anyone's role.

## Layers of protection
| Layer | What it does |
|---|---|
| Middleware | `/admin` needs a signed-in session. |
| `requireAdmin()` | Page **and** every server action read the role from the database; members are sent to `/dashboard?denied=1`. |
| Database functions | Every `admin_*` function starts with `_require_admin()` and raises *Administrators only.* otherwise. Visitors can't execute them at all. |
| Row Level Security | Only "Admins can read all …" policies let an admin see other people's profiles, journeys, requests and the admin log. |
| Admin log | `admin_actions` records who did what, to what, when and why. Only admins can read it; nobody can insert into it directly. |

Hiding the Admin link from members is a convenience only.

## Dashboard (`/admin`)
- **Overview**: registered users, published journeys (open + full), pending join requests, confirmed, completed and cancelled journeys; last-7-days counts; recent activity feed (`admin_recent_activity`).
- **Users**: search by name or email; suspend or reactivate members (not administrators, not yourself).
- **Journeys**: filter by status; remove a published/full/confirmed journey; remove an inappropriate description.
- **Join requests**: filter by status; remove an inappropriate message or note.
- **Admin log**: every moderation action with its reason.

Every action is two-step and needs a reason (3–200 characters).

## Effects of moderation
| Action | Function | Effect |
|---|---|---|
| Suspend | `admin_set_user_status(user, true, reason)` | Can't sign in (signed out on next request); their open/full journeys are hidden from visitors, search and Find a ride (updated read policy). |
| Reactivate | `admin_set_user_status(user, false, reason)` | Everything returns. |
| Remove journey | `admin_remove_ride(ride, reason)` | Journey cancelled with "Removed by an administrator: …", pending/accepted requests and seats released, publisher and passengers notified. |
| Remove description | `admin_clear_ride_description(ride, reason)` | Text replaced with "[Removed by an administrator]", publisher notified. |
| Remove message | `admin_clear_request_message(request, reason)` | Passenger message and publisher note replaced the same way. |

The old Part 5 function `admin_set_account_status` (no reason, no log) is no longer callable from the app.

## Files
- `supabase/migrations/20261206090000_admin_dashboard.sql`
- `src/lib/db/admin.ts` (reads + `runModeration`), `src/lib/admin/actions.ts` (`moderateAction`)
- `src/components/admin/ModerateForm.tsx`, `src/app/admin/page.tsx`

## Tests (`supabase/tests/database_tests.sql`, 118–127)
- 118 a member is refused all 6 admin functions · 119 a visitor is refused
- 120 a member can't make themselves admin · 121 a member can't suspend accounts
- 122 members can't read or write the admin log · 123 dashboard numbers match the tables
- 124 suspend hides journeys, reactivate restores them, both logged
- 125 can't suspend yourself; reason required
- 126 remove message + remove journey: cancelled, released, notified, logged
- 127 remove description; removing twice refused

Results: 128/128 locally; 118–127 passed on the live Supabase project (6 Dec 2026).
Browser: signed in as Aditi, opening `/admin` redirects to the dashboard with the "no access" message.
