# 18 · Testing, debugging and security audit (Part 19)

Audit dates: 6–7 Dec 2026. Environment: local website (`npm run dev` on the Windows laptop) against the live
Supabase project, plus a local PostgreSQL 16 copy of the database for repeatable tests.

> RideH4 is a **college demonstration prototype**. Passing these tests does **not** make it suitable for real-world
> transport operations: there is no identity verification, no real payments, no live location, no safety or
> emergency features, no insurance or legal compliance, and no load or penetration testing by professionals.

Every result below comes from a test that was actually run. Nothing is marked "Pass" from reading code alone.

## 1. How the tests were run
| Suite | What it is | Where it ran | Result |
|---|---|---|---|
| Database tests (`supabase/tests/database_tests.sql`) | 133 SQL tests acting as a visitor, three members and the administrator | **Live Supabase** (6 Dec) and local copy | **133 / 133 passed** (both) |
| Seat concurrency (`supabase/tests/concurrency_test.sh`) | Real parallel database sessions competing for the same seats (6 scenarios × 10 rounds) | Local copy | **60 / 60 passed** |
| Seat concurrency over the API (`npm run test:seats`) | Same idea through the Supabase API | Live (run by the user in Part 13) | 15 / 15 passed (Part 13; not re-run in Part 19) |
| Route matching unit tests (`npm run test:matching`) | Pure matching rules | Laptop | **20 / 20 passed** |
| Cost split unit tests (`npm run test:cost`) | Equal split and rounding | Laptop | **9 / 9 passed** |
| TypeScript check (`tsc --noEmit`) | Types across the whole app | Laptop | **No errors** |
| Schema audit query | Tables, RLS, policies, grants, foreign keys, unique indexes, definer functions | Live Supabase | See section 3 |
| Read-only API probe | Calls to the live REST API with only the public key (what an attacker has) | Live | See section 4 |
| Browser tests | Real clicks on the local website | Laptop + Chrome | See sections 2 and 5 |

## 2. Functional tests
| # | Test case | Expected result | Actual result | Pass/Fail |
|---|---|---|---|---|
| F1 | Register with an empty form | Every required field shows its own error; no account created | 5 field errors shown, nothing submitted | Pass |
| F2 | Log in with a sample account, `next` link kept | Signed in and sent to the requested page | Kunal returned to his search; admin returned to /admin | Pass |
| F3 | Log out | Session ended, "You've been logged out" | Shown, header switched to Log in / Sign up | Pass |
| F4 | Open a protected page while logged out | Sent to login with "Please log in to continue" | /admin → /login?next=/admin | Pass |
| F5 | Profile: only name and mobile can change | Role and status can't be changed | DB tests 120–121: role/status updates refused (permission denied) | Pass |
| F5b | Profile: invalid mobile (`12ab<script>`) | Rejected with a field error, nothing saved | "Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9"; Undo restored the old value. The server action runs the same check (`validateMobile`) | Pass |
| F6 | Publish a ride with one stop (4 steps + review) | Journey published after the review step | Published; **bug found** (see Fixes, #1) and fixed | Pass after fix |
| F7 | Find a ride Pune → Satara | Compatible journeys listed with explanations | 2 compatible, 1 potentially compatible | Pass |
| F8 | Search filters: vehicle Car / SUV, 4 seats | Results narrow correctly | Car: 2 compatible; SUV: none; 4 seats: none | Pass |
| F9 | Search with invalid filters (`seats=99`, `date=not-a-date`) | Field errors, no crash | **Crashed ("Something went wrong")** → fixed (Fixes #2); now shows "Choose a valid date." and "Choose between 1 and 4 seats." | Pass after fix |
| F10 | Intermediate destination search Satara → Kolhapur | Journey Pune → Kolhapur via Satara is found | 1 compatible | Pass |
| F11 | Ride details with nonsense URL values (`from=abc&to=-5&seats=999`) | Falls back to a valid part and 1–4 seats | Whole route, 4 seats | Pass |
| F12 | Ride details for an unknown id / not an id | Friendly "not on our route" page | Shown for both | Pass |
| F13 | Join request: send with a message | Pending request, withdraw available | "Request sent · Pending" | Pass |
| F14 | Accept a request | Seat booked, notification sent, share fixed | 1 seat booked, ₹570 agreed share, passenger notified | Pass |
| F15 | Reject a request | Status Rejected, passenger notified, no seat | DB tests 47–63 (lifecycle incl. reject) passed live | Pass (database) |
| F16 | Duplicate request | Second request refused | DB tests (duplicate request) + concurrency scenario E (6 at once → 1 stored) | Pass |
| F17 | Seat management per stretch | Seats counted per stretch | Pune→Satara 1 occupied, Satara→Karad 0 | Pass |
| F18 | Overbooking prevention under simultaneous accepts | Never more seats than exist | Concurrency scenarios A–F 60/60 | Pass |
| F19 | Cost splitting | ₹1,700 ÷ 2 = ₹850; rounding to paise | Shown; unit tests 9/9; DB tests 79–85 | Pass |
| F20 | Journey status: confirm, reopen, complete, cancel; invalid transitions refused | Allowed moves work, others refused | Confirm and cancel in browser; DB tests 86–104 (all transitions) | Pass |
| F21 | Notifications for request, accept, confirm, cancel, moderation | One notification per event, links work | All received by the right person | Pass |
| F22 | Ride history | Cancelled journey listed with "Estimated share (not due)" | Shown for passenger and publisher | Pass |
| F23 | Administrator dashboard and moderation | Tabs load; action needs a reason; logged; publisher notified | "Remove description" worked, logged, Aditi notified | Pass |
| F24 | Member opens /admin | Redirected, no admin data | Redirected to dashboard ("no access") | Pass |
| F25 | Member calls admin functions directly | Refused | DB test 118 (6 of 6 refused), 119 (visitor refused) | Pass |

## 3. Database tests
| # | Check | Expected | Actual (live) | Pass/Fail |
|---|---|---|---|---|
| D1 | Row Level Security on every table | On for all 7 tables, with policies | rides 4, join_requests 3, ride_participants 3, profiles 3, ride_stops 1, notifications 1, admin_actions 1 policies; RLS on for all | Pass |
| D2 | No direct writes from the browser | Clients have SELECT only | `anon`/`authenticated` grants: SELECT only (anon only on rides and ride_stops) | Pass |
| D3 | Foreign keys | Every relation enforced | 11 foreign keys (rides→profiles, requests→rides/profiles, participants→rides/profiles/requests, stops→rides, notifications→profiles/rides, admin log→profiles, profiles→auth users) | Pass |
| D4 | Constraints reject bad rows even bypassing the app | 5 seats, pickup = drop-off, unknown journey, 9 seats, unknown user all refused | DB test 132: 5 of 5 rejected | Pass |
| D5 | Duplicate request prevention | One active request per passenger per journey | Unique index `join_requests_one_active`; DB tests + concurrency E | Pass |
| D6 | One seat row per passenger | Unique confirmed participant | Unique index `ride_participants_one_confirmed` | Pass |
| D7 | Atomic seat updates | Row lock + capacity trigger | Concurrency 60/60 (parallel sessions) | Pass |
| D8 | Unauthorised data access | Members see only their own data | DB tests 116, 131 (no other profiles or notifications) | Pass |
| D9 | Security-definer functions pin `search_path` | None missing | Audit: 0 functions without `search_path` | Pass |
| D10 | Hidden journeys through helper functions | Nothing for cancelled/suspended journeys | **Found leaking** (Fixes #3); after fix DB tests 128–129 pass | Pass after fix |
| D11 | Trigger functions not callable | Permission denied | **Found callable** (Fixes #4); DB test 130 passes | Pass after fix |

## 4. Security review
| # | Area | Check | Result | Pass/Fail |
|---|---|---|---|---|
| S1 | Secret handling | Service-role key only on the server/scripts, never `NEXT_PUBLIC_` | Used only in `src/lib/supabase/admin.ts` (`server-only`, not imported by any page) and Node scripts | Pass |
| S2 | Secret handling | No keys or passwords in project files | Search for key/password patterns outside `.env.local`: none. `.env.local` is git-ignored. `.env.example` has placeholders only | Pass |
| S3 | Authentication | Every server action checks the login | All 13 server actions call `requireUser`/`requireAdmin` (scripted check) | Pass |
| S4 | Authentication | Open redirects after login | `safeNext` allows only `/path` (blocks `//evil` and `https://…`) | Pass |
| S5 | Authorisation | Roles read from the database, not the browser | `requireAdmin` + `is_admin()`; role/status not updatable by members (D2, F5) | Pass |
| S6 | Exposed personal information | Visitors can't read email/mobile, requests, seats, notifications | Live API probe with the public key: profiles, join_requests, ride_participants, notifications, admin_actions → **401 permission denied**; cancelled journeys → `[]` | Pass |
| S7 | Exposed personal information | Public names only | `public_profiles` view exposes only id, display name ("Aditi S.") and join date | Pass (see R4) |
| S8 | Unsafe input — HTML/script | Text shown as text | `<img src=x onerror=…>` in the search is escaped (`&lt;img`) | Pass |
| S9 | Unsafe input — SQL-like text | No SQL is built from text; input rejected or harmless | `Pune' OR 1=1 --` → "Use letters, numbers, spaces and . ' ( ) - only." All queries go through parameterised Supabase calls / database functions | Pass |
| S10 | Unsafe input — oversized | Length limits on the server | 3,000-character place → "Use 80 characters or fewer"; database checks cap text columns | Pass |
| S11 | Server-side validation | Same rules on the server as in the browser | Publish, search, profile, cancel, moderation validated in server actions **and** again in database functions/constraints | Pass |
| S12 | Browser security headers | Clickjacking and sniffing protection | **Missing** (Fixes #5); now X-Frame-Options SAMEORIGIN, nosniff, Referrer-Policy, Permissions-Policy; `X-Powered-By` removed | Pass after fix |

## 5. Responsiveness
Method: each page loaded inside a frame of fixed width in Chrome on 7 Dec; the check measures sideways scrolling,
which navigation is shown and whether an error page appears. Pages: home, Find (with results), Publish, ride details,
Requests, History, Notifications, Dashboard, Profile, Login.

| Layout | Width | Pages | Sideways scrolling | Navigation | Errors | Pass/Fail |
|---|---|---|---|---|---|---|
| Mobile | 390 px | 10 | none on all 10 | menu button (hamburger) | none | Pass |
| Tablet | 820 px | 10 | none on all 10 | menu button (hamburger) | none | Pass |
| Desktop | 1280 px | 10 | none on all 10 | full navigation bar | none | Pass |

Visual spot checks: Find (390 px), ride details (820 px), every page at desktop width during Parts 18–19.
Earlier phone-width overflow on the homepage and the journey status timeline was fixed in Part 18.

## 6. Fixes applied in Part 19
| # | Problem (reproducible) | Fix | Verified by |
|---|---|---|---|
| 1 | Clicking "Next: Review" on Publish a ride published the journey without the review step (found in Part 18). | Separate React keys for the Next and Publish buttons. | Browser re-test: stops at Review |
| 2 | `/find?date=not-a-date` (or any invalid date) crashed the page: the "nearby date" suggestions called `addDays()` on the invalid text. | Suggestions only for a valid date (`src/app/find/page.tsx`). | Browser: now shows field errors |
| 3 | `ride_segment_seats`, `estimate_contribution`, `ride_seat_summary`, `ride_cost_split` returned stops, seats or estimates for journeys the caller cannot see (cancelled journeys, suspended members). | Migration `20261206100000_security_hardening.sql`: shared `_ride_visible_to_caller()` rule, same as the read policies. | DB tests 128–129 (local + live); live API probe returns `[]` / "Journey not found." |
| 4 | Trigger functions (`handle_new_user`, `handle_user_email_change`, `set_updated_at`) and `_check_reason` were executable by visitors. | Execute permission revoked (same migration). | DB test 130; live audit |
| 5 | No browser security headers. | Added in `next.config.ts` (X-Frame-Options SAMEORIGIN, nosniff, Referrer-Policy, Permissions-Policy). | Response headers checked in the browser |
| 6 | Test harness only: the local stand-in for `auth.uid()` failed on an empty login token. | Matched Supabase's real definition (test database only; the live project was never affected). | 133/133 locally |

## 7. Remaining issues and limits (not fixed)
| # | Issue | Risk for the demo | Suggested next step |
|---|---|---|---|
| R1 | No Content-Security-Policy header. | Low (React escapes output; no user HTML is rendered). | Add a CSP when the site is deployed as a production build. |
| R2 | No rate limiting of our own (relies on Supabase Auth's built-in limits for login/sign-up). | Low for a demo. | Add limits on request/publish actions before any public use. |
| R3 | Production build (`npm run build`) not run from here. | Unknown build-only errors are possible. | Run `npm run build` on the laptop once. |
| R4 | `public_profiles` lists the display name and join date of every member, including members who never published. | Low (no contact details). | Limit the view to members with visible journeys. |
| R5 | Development-mode pages are slow on first load (2–15 s). | Presentation only. | Use a production build for the demo. |
| R6 | Email confirmation, password reset emails and real sign-up of new users were tested in Part 5, not repeated here (they would create live accounts/emails). | Low. | — |
| R7 | Not suitable for real-world transport operations (see the note at the top). | — | Out of scope for this project. |

## 8. Test data left in the live project
- Cancelled journey "Pune → Karad" (20 Dec) by Aditi with Kunal's cancelled seat and its notifications (Part 18 workflow); its description was removed in the admin test.
- One admin log entry ("Cleared the description of Pune → Karad").
- Database test journeys are created and deleted by the test script itself.
