# RideH4: Project Handover Document

**A Route-Based Ride-Sharing and Cost-Splitting Platform**

| | |
|---|---|
| Course | First-year B.Tech, Engineering Design and Innovation (EDI) project |
| Project type | Working web-application prototype for demonstration |
| Version | 1.0 (final for demonstration) |
| Handover date | 7 December 2026 |
| Project folder | `RideH4/` (see the main `README.md`) |

> **Important:** RideH4 is a **college demonstration prototype**. It is **not deployed** on the public internet and is **not a real
> transport service**. It has **no real payments, no GPS or live tracking, no SMS/email/push notifications** and no identity or
> driver verification. All users and journeys are fictional and all cost figures are **simulated estimates**.

---

## 1. Executive summary
Many people travel the same intercity routes (for example Pune → Satara → Karad → Sangli) with empty seats, while others need only
part of that route. Informal coordination through chats misses partial matches, splits costs unfairly and leads to overbooking.

RideH4 lets a **publisher** post a journey with **intermediate stops**, and lets a **passenger** search by their own pickup and
drop-off. A **route-matching engine** finds journeys that pass the pickup and then the drop-off, even when the passenger rides only
part of the route. Passengers send **join requests**, publishers **accept or reject** them, **seats are tracked on every stretch**
(with database-level protection against overbooking), and the **estimated cost** is shared and recalculated as people join.
In-app **notifications**, **ride history** and a protected **administrator dashboard** complete the system.

The project was built in 20 documented parts, tested with **133 database tests, 29 unit tests, a concurrency test and full browser
walkthroughs**, and checked in a security audit.

## 2. Objectives and how they were met
| # | Objective | Delivered | Where to see it |
|---|---|---|---|
| O1 | Publish planned journeys | 4-step publish form with review | *Publish a ride* |
| O2 | Search for journeys | Search by pickup, drop-off, date, time, seats, vehicle | *Find a ride* |
| O3 | Identify compatible routes | Rule-based matcher: Compatible / Potentially compatible / Not compatible, with reasons | *Find a ride* results, "Why it's a match" |
| O4 | Intermediate destinations | Up to 6 ordered stops; join any part of the route | Journey page route timeline |
| O5 | Request to join | Request with seats and a message; withdraw | Journey page, *Requests → Requests I sent* |
| O6 | Accept or reject | Accept/Decline with an optional note | *Requests → Requests for my journeys* |
| O7 | Manage seats | Seats per stretch; atomic, locked updates; no overbooking | *Seats* card on the journey page |
| O8 | Estimate and divide costs | Distance-based passenger share + equal split view | *Cost sharing* card, search results |

## 3. Features delivered
| Module | Main functions |
|---|---|
| Homepage | Live upcoming journeys, quick search, how it works, cost-split example, safety/privacy/terms/contact pages |
| Registration and login | Supabase Auth (passwords never stored by the app), validation, sample-account tiles, password reset, logout, suspended-account handling |
| Profiles | Edit name and mobile only; others see "First L." names, never email or phone |
| Dashboard | Upcoming journeys, published journeys, my requests, history, notifications |
| Publish a ride | Route with stops and suggested distances, date/time, vehicle, seats, cost (max ₹15/km), review step |
| Find a ride | Matching with explanations, filters, empty states with suggestions |
| Ride details | Route timeline, journey status timeline, seats per stretch, cost sharing, publisher summary, join panel, publisher management |
| Join requests | Send, withdraw, accept, reject, cancel seat; duplicates refused |
| Seat management | Per-stretch counting, capacity trigger with row lock, available/full kept automatically |
| Cost estimation | Passenger share by distance (agreed maximum fixed at acceptance), equal split card, rounding to paise |
| Journey status | Published → Confirmed → Completed, Full (automatic), Cancelled; invalid changes refused by the database |
| Notifications | In-app notifications for requests, answers, cancellations, status changes and moderation; read/unread |
| Ride history | All / Published / Joined / Completed / Cancelled with participation status and estimated contribution |
| Admin dashboard | Platform numbers, activity feed, users (suspend/reactivate), journeys (remove, clear description), requests (clear message), admin log |

Feature details: `documentation/04-…` to `16-…`.

## 4. System architecture
```
Browser (React pages, Next.js)
      │  HTTPS (local: http://localhost:3000)
      ▼
Next.js server (App Router)  ── middleware: login check for protected pages
  • Server components read data as the logged-in user
  • Server actions validate input, then call database functions
      │  Supabase client (anon key + user session)
      ▼
Supabase
  • Auth: accounts and sessions
  • PostgreSQL: 7 tables, Row Level Security on all, 47 functions, triggers for seats and statuses
```
**Design principles:** the browser never writes to tables directly; every change goes through a database function that checks the
user and the rules and locks the rows it changes (the one exception, editing your own name and mobile, is a direct update that
Row Level Security and column permissions limit to those two fields). Roles are read from the database, never from the browser. Money is stored in paise.

**Technology:** Next.js 15, React 19, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL + Auth), lucide-react.

## 5. Deliverables checklist
| # | Deliverable | Location | Status |
|---|---|---|---|
| 1 | Complete source code | `src/` (116 TypeScript files), `scripts/` | Done |
| 2 | Organised folder structure | Described in `README.md` §1 | Done |
| 3 | Database schema | `documentation/19-database-schema.md`, `supabase/schema_snapshot.sql` | Done |
| 4 | Supabase migration files | `supabase/migrations/` (12 files, order in `migrations/README.md`) | Done, verified on an empty database |
| 5 | Environment variable template | `.env.example` | Done (placeholders only) |
| 6 | Installation instructions | `README.md` §3 | Done |
| 7 | Local development instructions | `README.md` §6, `scripts/start-website.bat` | Done |
| 8 | Supabase setup instructions | `README.md` §4, `supabase/README.md` | Done |
| 9 | Demo account instructions | `README.md` §7 | Done |
| 10 | Feature documentation | `documentation/04`–`17`, this document §3 | Done |
| 11 | Testing report | `documentation/18-testing-report.md` | Done |
| 12 | Known limitations | This document §8 | Done |
| 13 | Future enhancements | This document §9 | Done |
| + | Demonstration script | `documentation/20-demo-script.md` | Done |

## 6. Final review (7 December 2026)
| Check | How it was verified | Result |
|---|---|---|
| Every major feature | Full 10-step demo workflow run live (§7), plus Part 18 two-account workflow and Part 19 functional tests | Pass |
| Database persistence | Journey, request, seat, notifications and status changes made in the browser were read back from Supabase on other pages, by the other user, after logging out and in | Pass |
| Authentication and permissions | 133 database tests on the live project (visitor, members, admin); member blocked from `/admin`; live API probe with the public key | Pass |
| Responsive layouts | 10 pages × 3 widths (390, 820, 1280 px): no sideways scrolling, correct navigation, no errors | Pass |
| Can be started with the documented instructions | Fresh empty database built only from the 12 migrations + `seed:users` accounts + seed files → 133/133 tests; website started with `scripts/start-website.bat` (`npm run dev`) | Pass |
| Unit tests and type check | `npm run test:matching` 20/20, `npm run test:cost` 9/9, `tsc` clean | Pass |
| Production build | `npm run build` not run by the developer assistant (see §8) | **Not verified** |

## 7. Final demonstration workflow: rehearsal result (7 Dec 2026, live project)
| Step | Result observed |
|---|---|
| 1. User logs in | Kunal logged in with the sample tile and was taken to *Publish a ride*. |
| 2. Publisher creates Pune → Sangli with stops | Pune → Satara → Karad → Sangli, 247 km, today 12:50 pm, 3 seats, ₹2,470; review step shown; "Your journey is live". |
| 3. Passenger searches Pune → Satara | Aditi searched Pune → Satara for 7 Dec. |
| 4. Compatible journey identified | "1 compatible": **Compatible · Part of route**, "Your part: Pune → Satara", estimated share **₹570**. |
| 5. Join request | Sent with a message; status **Pending**. |
| 6. Publisher accepts | Accepted; agreed share ₹570; Aditi notified ("Request accepted"). |
| 7. Seats updated | Pune → Satara **1 occupied / 2 free**; other stretches 3 free; journey card "2 of 3 seats free". |
| 8. Cost recalculated | Equal split **₹2,470 ÷ 1 → ₹2,470 ÷ 2 = ₹1,235 each**; Aditi's distance share ₹570 (114 of 247 km). |
| 9. Both dashboards | Kunal: "You're driving · 1 of 3 seats booked". Aditi: "Passenger · Pune → Satara · 1 seat · with Kunal M. · Your share (max) ₹570". |
| 10. Completed and in history | After 12:50 pm Kunal clicked **Mark as completed**: status timeline Completed, Aditi notified ("Journey completed"), journey listed under *History → Completed* for both (Kunal ₹1,235, Aditi ₹570). |

All 10 steps passed. RideH4 allows *Mark as completed* only after the departure time, so the journey was published for a time a few minutes ahead.

## 8. Known limitations
**Simulated or not included (by design for a college prototype)**
- No real payments, UPI or wallets: contributions are estimates; RideH4 never collects or transfers money.
- No GPS, maps, live tracking or live routing: distances are approximate sample values entered or suggested from a fixed table.
- Notifications are in-app only: no SMS, email or push messages.
- No identity, licence or vehicle verification; no ratings or reviews; no emergency or safety features.
- Not deployed on the internet; runs on a local computer with a cloud Supabase database. **Not suitable for real-world transport operations.**

**Planned in the requirements but not built**
- Ratings after a trip (FR-V, priority "could").
- Simulated "marked as paid" contribution status.
- Administrator management of places/distances and settings, and one-click reset of sample data (FR-D4, D5, D7).
- Time-based expiry: pending requests become `expired` only when the publisher marks the journey completed; nothing expires automatically when a date passes, and past journeys stay "Published" until the publisher completes or cancels them.

**Technical limitations**
- `npm run build` (production build) was not run by the developer assistant; run it once before a deployment.
- Development mode is slow on the first visit to each page (2–15 s).
- No Content-Security-Policy header and no custom rate limiting (Supabase Auth limits apply to login and sign-up).
- Place names are free text with a sample list; spelling variants are matched by a small alias table only.
- Two cost figures can appear for a part-route passenger (distance-based share vs equal split); this is by design and explained on screen, but should be explained in the presentation.

## 9. Future enhancement suggestions
| Priority | Enhancement | Benefit |
|---|---|---|
| High | Deploy to a hosting service (e.g. Vercel) with a production build, CSP and rate limiting | Real URL for testing with classmates |
| High | Maps and geocoding (place search, route distance from a routing API) | Accurate distances and fewer spelling problems |
| High | Ratings and reviews after completed journeys | Trust between members |
| Medium | Simulated payment status (pending / marked paid), later a UPI payment link | Closes the cost-sharing loop |
| Medium | Email or SMS notifications for accepted/cancelled journeys | Users don't need to keep the site open |
| Medium | Automatic expiry of old requests and past journeys | Cleaner lists and history |
| Medium | Identity and driver verification (college ID, licence) and an emergency contact feature | Safety |
| Low | Admin tools for places, distances, settings and resetting demo data | Easier demonstrations |
| Low | Progressive Web App / mobile app, Marathi and Hindi language options | Reach more users |
| Low | Recurring journeys (e.g. every Friday) and saved searches with alerts | Convenience for regular travellers |

## 10. How to run it (summary)
1. Install Node.js 20.9+ and run `npm install` in the project folder.
2. Create a Supabase project, run the 12 migrations in order, copy `.env.example` to `.env.local` and fill in the keys.
3. `npm run seed:users`, then run the two seed files for sample journeys.
4. `npm run dev` (or double-click `scripts/start-website.bat`) and open <http://localhost:3000>.
5. Log in with a sample account (`aditi@rideh4.example` / `kunal@rideh4.example`, password `RideH4-demo-2026`).

Full instructions: `README.md`. Demonstration: `documentation/20-demo-script.md`.

## 11. Security and privacy summary
- Passwords are handled by Supabase Auth; the app never stores them.
- Row Level Security on every table; the browser has read-only access and can only see permitted rows.
- All changes go through validated database functions (own name/mobile edits: a direct update limited to those two fields); roles are checked in the database; nobody can make themselves an administrator.
- Other members see only "First L." names; email addresses and phone numbers are never shown.
- The service-role key exists only in `.env.local` (ignored by Git) and is used only by local scripts.
- Browser security headers (frame, sniffing, referrer and permissions policies) are set.
- Details: `documentation/18-testing-report.md` §4.

## 12. Document map
| Document | Content |
|---|---|
| `README.md` | Installation, Supabase setup, environment variables, running, demo accounts, tests |
| `documentation/01-project-requirements.md` | Problem, objectives, scope, requirements, acceptance criteria |
| `documentation/02-design-system.md`, `03-architecture.md` | Design system, technical architecture |
| `documentation/04`–`16` | Feature notes (authentication … admin dashboard) |
| `documentation/17-integration-review.md` | Integration review and UI polish |
| `documentation/18-testing-report.md` | Testing, debugging and security audit |
| `documentation/19-database-schema.md` | Database schema |
| `documentation/20-demo-script.md` | Demonstration script |
| `documentation/21-project-handover.md` | This document |
