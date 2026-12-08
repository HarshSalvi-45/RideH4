# RideH4

**A Route-Based Ride-Sharing and Cost-Splitting Platform**: a first-year B.Tech EDI (Engineering Design and Innovation) college project.

RideH4 lets a member publish a journey they are already making (for example Pune → Satara → Karad → Sangli) and lets other members
join **any part of that route**. Seats are counted per stretch of road, and the trip cost is shared as an estimate.

> **Demonstration prototype.** All users and journeys are fictional. Live site: **https://rideh4.vercel.app** (Vercel + Supabase).
> Maps use OpenStreetMap; live location uses the browser's GPS; online payment uses **Razorpay in test mode only (no real money)**.
> There are no SMS/email/push notifications and no real transport service. It is not suitable for real-world transport operations.

---

## About the project
RideH4 – Shared Journey Platform connects people travelling towards the same destination or along similar routes. It allows users to create rides, discover available journeys, join existing rides and share travel expenses.

**Problem statement.** Many people travel along similar routes but travel independently, resulting in higher individual transportation costs and underutilisation of available vehicle capacity. RideH4 aims to provide a common platform where travellers can connect and coordinate shared journeys.

**Objectives**
- Allow users to register and log in.
- Enable users to create and publish rides.
- Allow travellers to search for available rides.
- Enable users to join existing rides.
- Manage passenger capacity.
- Calculate and display individual cost shares.

**Main modules:** 1. Frontend and User Interface · 2. Ride Creation and Management · 3. Authentication and Database · 4. Ride Joining and Cost Sharing

**Technology stack:** Next.js and React (frontend and backend), Supabase PostgreSQL (database), Supabase Auth (authentication), Git and GitHub (version control), Vercel (hosting).

**Project team:** four-member FY B.Tech Computer Engineering project group.

---

## Contents
1. [What is in this folder](#1-what-is-in-this-folder)
2. [Requirements](#2-requirements)
3. [Installation](#3-installation)
4. [Supabase setup](#4-supabase-setup)
5. [Environment variables](#5-environment-variables)
6. [Local development](#6-local-development)
7. [Demo accounts](#7-demo-accounts)
8. [Tests](#8-tests)
9. [Documentation index](#9-documentation-index)
10. [Simulated and unfinished functionality](#10-simulated-and-unfinished-functionality)

---

## 1. What is in this folder

```
RideH4/
├── src/                      Application source code (Next.js App Router, TypeScript)
│   ├── app/                  Pages and routes (one folder per URL, e.g. app/find → /find)
│   ├── components/           React components grouped by feature (rides, find, requests, admin, ui, layout …)
│   ├── lib/                  Server logic: auth, database access (lib/db), matching, cost split, server actions
│   ├── types/                Shared TypeScript types
│   ├── utils/                Small helpers (formatting, class names)
│   └── middleware.ts         Login check for protected pages
├── supabase/
│   ├── migrations/           12 SQL migration files: the complete database (run in name order)
│   ├── seed/                 Fictional sample journeys and past journeys
│   ├── tests/                Database test suite (133 tests) and seat concurrency test
│   └── schema_snapshot.sql   The whole schema in one file (reference only)
├── scripts/                  Helper scripts (create sample accounts, start the website, seat test)
├── documentation/            Requirements, design, feature notes, testing report and handover document
├── design/                   Design tokens and visual style guide
├── .env.example              Template for the environment variables (no real values)
└── package.json              Dependencies and npm scripts
```

**Technology:** Next.js 15 (React 19, TypeScript), Tailwind CSS 4, Supabase (PostgreSQL database + Auth), lucide-react icons.

## 2. Requirements
- **Node.js 20.9 or newer** (tested with Node 22). Check with `node -v`.
- npm (installed with Node.js).
- A free **Supabase** account (<https://supabase.com>) for the database and login.
- A modern browser (Chrome, Edge or Firefox).

## 3. Installation

```bash
# 1. Open a terminal in the RideH4 folder
cd RideH4

# 2. Install the dependencies (once)
npm install

# 3. Create your environment file from the template
copy .env.example .env.local      # Windows Command Prompt
cp .env.example .env.local        # macOS / Linux / Git Bash
```

Then follow **section 4** to create the database and fill in `.env.local`.

## 4. Supabase setup

1. **Create a project** at <https://supabase.com> → *New project*. Choose a region close to you (for example Mumbai) and keep the database password safe.
2. **Copy the keys**: *Project Settings → API*.
   - *Project URL* → `NEXT_PUBLIC_SUPABASE_URL`
   - *anon / publishable key* → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - *service_role / secret key* → `SUPABASE_SERVICE_ROLE_KEY` (**server only, never share it**)
3. **Create the database**: open *SQL Editor → New query*, then paste and **Run each file in `supabase/migrations/` one at a time, in name order**:

   | # | File | Adds |
   |---|---|---|
   | 1 | `20261206000000_profiles_and_roles.sql` | Profiles, member/admin roles, account status |
   | 2 | `20261206010000_rides_requests_notifications.sql` | Journeys, stops, join requests, seats, notifications, core functions |
   | 3 | `20261206020000_ride_editing.sql` | Editing a journey |
   | 4 | `20261206030000_search_rides.sql` | Search |
   | 5 | `20261206040000_publisher_summary.sql` | Public publisher summary |
   | 6 | `20261206050000_seat_safety.sql` | Overbooking protection |
   | 7 | `20261206060000_cost_split.sql` | Equal cost split |
   | 8 | `20261206070000_journey_status_value.sql` | "Confirmed" status value (run on its own) |
   | 9 | `20261206070100_journey_status.sql` | Journey status rules |
   | 10 | `20261206080000_notifications_history.sql` | Notification updates |
   | 11 | `20261206090000_admin_dashboard.sql` | Administrator dashboard and moderation |
   | 12 | `20261206100000_security_hardening.sql` | Security fixes from the audit |
   | 13 | `20261207090000_map_places.sql` | Saved map locations for picked places |
   | 14 | `20261207100000_live_location.sql` | Live location sharing |
   | 15 | `20261207110000_payments.sql` | Razorpay test-mode payment records |
   | 16 | `20261208090000_trust_and_safety.sql` | Auto-expiry, ride OTP, ratings, refunds |

   If the editor warns about "destructive operations", that is expected (the files replace functions and policies); choose *Run*.
4. **Auth settings** (*Authentication → Providers → Email*): keep Email enabled. For a classroom demo you may turn **off** "Confirm email" so new accounts can log in immediately (fictional addresses cannot receive mail).
   Under *Authentication → URL Configuration* set the Site URL to `http://localhost:3000`.
5. **Fill in `.env.local`** (section 5), then **create the demo accounts**:
   ```bash
   npm run seed:users
   ```
   It creates Aditi, Kunal, Neha (members) and the administrator. The administrator password is printed **once**; it is taken from `SEED_ADMIN_PASSWORD` in `.env.local` if you set one.
6. **Add sample journeys** (optional but recommended for the demo): in the SQL Editor run `supabase/seed/sample_rides.sql`, then `supabase/seed/sample_history.sql`.
7. **Check it**: open <http://localhost:3000/api/health> after starting the site (section 6). It should report the database as ok.

## 5. Environment variables

`.env.example` is the template. `.env.local` holds the real values and is **ignored by Git**; never commit or share it.

| Variable | Where it is used | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Links in auth emails (use `http://localhost:3000` locally) | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser and server (protected by Row Level Security) | No (public by design) |
| `SUPABASE_SERVICE_ROLE_KEY` | Only the scripts in `scripts/` (seeding, tests) | **Yes, never put it in browser code** |
| `SEED_ADMIN_PASSWORD` | Optional: password `npm run seed:users` gives the admin account | **Yes** |

## 6. Local development

```bash
npm run dev
```
Open <http://localhost:3000>. Keep the terminal open while you use the site.

**Windows shortcut:** double-click `scripts/start-website.bat` (it runs `npm run dev` in the project folder). Keep the black window open.

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload (first visit to each page takes a few seconds) |
| `npm run build` then `npm start` | Production build and server (faster; recommended for the final presentation) |
| `npm run typecheck` | TypeScript check |
| `npm run seed:users` | Create the demo accounts |
| `npm run test:matching` | Route-matching unit tests |
| `npm run test:cost` | Cost-split unit tests |
| `npm run test:seats` | Simultaneous seat requests against your Supabase project |

## 7. Demo accounts

| Account | Email | Password | Role |
|---|---|---|---|
| Aditi Sharma | `aditi@rideh4.example` | `RideH4-demo-2026` | Member (try finding a ride) |
| Kunal Mehta | `kunal@rideh4.example` | `RideH4-demo-2026` | Member (try publishing a ride) |
| Neha Patil | `neha@rideh4.example` | `RideH4-demo-2026` | Member |
| RideH4 Admin | `admin@rideh4.example` | value of `SEED_ADMIN_PASSWORD` in `.env.local` | Administrator |

On the login page, tap **Aditi Sharma** or **Kunal Mehta** under *Sample accounts* to fill the form. The administrator is not listed
on the login page on purpose. All accounts and email addresses are fictional; the shared member password exists only for this demo.

The step-by-step presentation script is in `documentation/20-demo-script.md`.

## 8. Tests
- **Database (133 tests):** SQL Editor → paste `supabase/tests/database_tests.sql` → Run → every row should show `passed = true`.
  (Choose *Run without RLS* if asked: it only refers to the temporary results table.)
- **Unit tests:** `npm run test:matching` (20) and `npm run test:cost` (9).
- **Seat concurrency:** `npm run test:seats` (or double-click `scripts/run-seat-test.bat`).
- Full results: `documentation/18-testing-report.md`.

## 9. Documentation index
| File | Topic |
|---|---|
| `documentation/21-project-handover.md` | **Project handover document (start here)** |
| `documentation/20-demo-script.md` | Final demonstration script (10 steps) |
| `documentation/19-database-schema.md` | Database schema, relationships and security |
| `documentation/18-testing-report.md` | Testing, debugging and security audit |
| `documentation/01`–`03` | Requirements, design system, architecture |
| `documentation/04`–`17` | One note per feature/part (authentication … integration review) |
| `design/style-guide.html` | Visual style guide (open in a browser) |

## 10. Simulated and unfinished functionality
- **Real (added in Part 21):** route maps and place picking (OpenStreetMap, Leaflet), road distances (public OSRM demo server), live location shared from the driver's browser GPS, online payment of a passenger's agreed share through **Razorpay test mode**, and hosting on Vercel.
- **Simulated / limited:** payments use test mode only (no real money; live keys are refused by the code), all users and journeys are fictional, the free map and routing services have no uptime guarantee (the app falls back to straight lines and estimates).
- **Not included:** refunds, payouts to drivers, SMS/email/push notifications (in-app only), identity or driver verification, ratings and reviews.
- **Added in Part 22:** ride OTP (boarding code checked by the driver), ratings and reviews, automatic expiry of old journeys and requests, test-mode refunds when a paid seat is cancelled, an emergency 112 / share-trip card, a Content-Security-Policy and a sitemap.
- Details: `documentation/22-maps-gps-payments.md` and `documentation/23-trust-and-safety.md`.
- See *Known limitations* and *Future enhancements* in `documentation/21-project-handover.md`.
