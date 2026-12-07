# RideH4 — Technical Architecture and Project Setup

**Document:** Part 3: Technical architecture and project setup
**Version:** 1.0
**Date:** 5 December 2026

---

## 1. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 15 (App Router)** | Pages, layouts, server code and API routes in one project |
| UI library | **React 19** | Server Components by default; client components only where needed |
| Language | **TypeScript (strict)** | Catches errors early; shared types for journeys, requests and money |
| Styling | **Tailwind CSS 4** | Utility classes generated from the RideH4 design tokens |
| Icons | **lucide-react** | The outline icon set chosen in the design system |
| Fonts | **next/font** (Sora, Inter) | Self-hosted at build time; no layout shift |
| Auth | **Supabase Auth** via `@supabase/ssr` | Cookie-based sessions that work in server code |
| Database | **Supabase PostgreSQL** | Relational data, Row Level Security, transactions for seat booking |
| Server logic | **Server Components, Server Actions, Route Handlers** | All fares, seats and permissions checked on the server |

## 2. Folder structure

```
RideH4/
├── CLAUDE.md                  Project context and rules for each part
├── README.md                  How to install and run
├── package.json               Dependencies and scripts
├── tsconfig.json              TypeScript settings (strict, "@/..." import alias)
├── next.config.ts             Next.js settings
├── postcss.config.mjs         Connects Tailwind CSS 4
├── .env.example               Placeholder environment variables (safe to commit)
├── .gitignore                 Keeps secrets, node_modules and builds out of Git
├── .gitattributes             Consistent line endings on Windows
│
├── design/                    Design reference (Part 2)
│   ├── tokens.css
│   └── style-guide.html
├── documentation/             Project documents (Parts 1–3; suggested "docs/")
│
├── supabase/
│   ├── README.md              How to connect a Supabase project
│   └── migrations/            SQL migrations (database part)
│
└── src/
    ├── middleware.ts          Refreshes the Supabase session on each request
    ├── app/                   Routes (App Router)
    │   ├── layout.tsx         Root layout: fonts, header, main, footer, skip link
    │   ├── page.tsx           Homepage (temporary setup check for Part 3)
    │   ├── globals.css        Tailwind + RideH4 design tokens
    │   ├── loading.tsx        Default loading skeleton
    │   ├── error.tsx          Error screen with "Try again"
    │   ├── not-found.tsx      404 page
    │   ├── global-error.tsx   Fallback if the root layout fails
    │   ├── icon.svg           Favicon (route mark)
    │   └── api/health/route.ts  GET /api/health
    ├── components/
    │   ├── ui/                Button, Card, Alert, Spinner, Skeleton, EmptyState, StatusChip
    │   ├── layout/            SiteHeader, SiteFooter, Container, PageHeader, Logo
    │   └── feedback/          ErrorView, PageLoading
    ├── lib/
    │   ├── constants.ts       App name, tagline, timezone, navigation links
    │   └── supabase/          env.ts, client.ts, server.ts, middleware.ts, admin.ts
    ├── hooks/                 useMediaQuery
    ├── types/                 Domain types (index.ts) and database types (database.ts)
    └── utils/                 cn (class names), format (₹, dates, times, km)
```

The suggested `docs/` folder already exists as `documentation/` from Parts 1 and 2. It was kept under that name so that existing links in CLAUDE.md keep working.

### Where new code goes

| Kind of code | Folder |
|---|---|
| A new page | `src/app/<route>/page.tsx` (with its own `loading.tsx` and `error.tsx` if it loads data) |
| A reusable visual piece | `src/components/ui/` |
| Something specific to one feature (e.g. journey card) | `src/components/<feature>/` (e.g. `components/journeys/`) |
| Business rules (route matching, cost splitting) | `src/lib/<feature>/` as plain TypeScript functions with unit tests |
| Database reads and writes | `src/lib/<feature>/queries.ts` and server actions in `src/app/<route>/actions.ts` |
| Shared types | `src/types/` |
| Small helpers with no app knowledge | `src/utils/` |
| Browser-only React hooks | `src/hooks/` |
| SQL | `supabase/migrations/` |

## 3. Main conventions

- **Server first.** Components are Server Components unless they need state or browser events; those start with `"use client"`.
- **Trust only the server.** Costs, seats and permissions are calculated and checked on the server. Browser values are never trusted.
- **Money in integer paise.** Shown with `formatINR()`.
- **India time.** Dates and times are shown with `formatDate()` and `formatTime()` in Asia/Kolkata.
- **Design tokens only.** Tailwind's default colours are removed in `globals.css`; only RideH4 colours exist (e.g. `bg-navy-900`, `text-blue-600`, `bg-success-50`).
- **Import alias.** `@/` points at `src/`, e.g. `import { Button } from "@/components/ui/Button"`.
- **Server action results** use the `ActionResult` type: `{ ok: true, data }` or `{ ok: false, error, fieldErrors }`.

## 4. Supabase clients

| File | Where it runs | Key used |
|---|---|---|
| `lib/supabase/client.ts` | Browser (Client Components) | Public anon / publishable key |
| `lib/supabase/server.ts` | Server Components, Server Actions, Route Handlers | Public key + the user's session cookies |
| `lib/supabase/middleware.ts` | Every request, via `src/middleware.ts` | Refreshes the session |
| `lib/supabase/admin.ts` | Server only (`server-only` guard) | Service role key, for seeding and admin tasks |
| `lib/supabase/env.ts` | Both | Reads the settings and detects placeholders |

Until real values are put in `.env.local`, `isSupabaseConfigured()` returns false: the middleware does nothing and the app still runs.

## 5. Environment variables

| Name | Public? | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Yes | Base address for auth redirects |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public key; data is protected by Row Level Security |
| `SUPABASE_SERVICE_ROLE_KEY` | **No, server only** | Full-access key for seeding; never sent to the browser |

`.env.example` holds placeholders only. `.env.local` holds real values and is excluded by `.gitignore`.

## 6. Error handling and loading

| Situation | Handled by |
|---|---|
| A page is loading data | `app/loading.tsx` → `PageLoading` skeleton (pages can add their own) |
| A page throws an error | `app/error.tsx` → "Something went wrong" with Try again |
| The root layout fails | `app/global-error.tsx` |
| Unknown address | `app/not-found.tsx` → 404 page |
| Missing Supabase settings | `getSupabaseEnv()` throws a clear setup message; the homepage shows a warning |
| Inline messages in pages | `Alert` (success, warning, error, info) |
| No data | `EmptyState` |

## 7. Setup test

| Step | Result |
|---|---|
| Install dependencies | **Not run by Claude:** the package registry (npmjs.org) is blocked in Claude's environment. Run `npm install` on your computer |
| Start the development server | Not run, for the same reason |
| Open the app | To be checked on your computer: navy header, "Development setup" card, `/api/health` |
| Syntax check of every TypeScript file | Passed (TypeScript compiler, syntax only) |
| JSON files parse | Passed |

### Expected result after `npm run dev`
- <http://localhost:3000>: the RideH4 header, a navy hero with "Share the route. Split the cost.", and the Development setup card showing Next.js ✓, Tailwind ✓ and Supabase *Pending* (until `.env.local` is filled in).
- <http://localhost:3000/api/health>: `{"status":"ok","app":"RideH4","supabaseConfigured":false,...}`.
- <http://localhost:3000/find>: the RideH4 404 page (the page is built later).

## 8. Git

- The folder is a Git repository (`git init`, default branch `main`).
- `.gitignore` excludes `node_modules/`, `.next/`, every `.env*` file except `.env.example`, Supabase local state and editor files.
- No commit has been made yet.
