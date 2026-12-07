# RideH4 — Ride Details and Intermediate Destinations

**Document:** Part 10: Ride details and intermediate destinations
**Version:** 1.0
**Date:** 6 December 2026

## 1. The journey page (`/rides/[id]`)

| # | Shown | Source |
|---|---|---|
| 1 | Publisher: display name ("Neha P."), member since, journeys published, completed, passengers carried. No phone, email or full name | `publisher_summary` database function |
| 2–4 | Start, destination and ordered stops: a numbered strip (Start → Stop 1 → Stop 2 → Destination) and a vertical timeline with times, distance and free seats per stretch | `rides`, `ride_stops`, `ride_segment_seats` |
| 5–6 | Departure date and time, vehicle category | `rides` |
| 7–8 | Total seats; seats free for the whole route; free seats on every stretch | `ride_segment_seats` |
| 9 | Estimated total trip cost and cost per km | `rides` |
| 10 | Your estimated contribution for the chosen part and seats (or your agreed maximum if you have a seat) | `estimate_contribution` / `ride_participants` |
| 11 | Description (or a note if there is none) | `rides` |
| 12 | Status chip (Open, Full, Started, Completed, Cancelled) plus "Departed" when the time has passed | `rides` |

The page is always rendered fresh from the database (`force-dynamic`), and every action refreshes it.

## 2. Request to join

- **Choose your part:** pickup, drop-off (only later stops are offered) and seats (1–4). The share and free seats are recalculated by the database.
- **Request to join** with an optional message (up to 200 characters) → database function `request_to_join` (checks everything again) → the publisher is notified.
- **States shown to the viewer:**

| Viewer / situation | What they see |
|---|---|
| Visitor (not logged in) | Everything public, plus "Log in to request a seat" (returns here after login) |
| Member, journey open | Part picker, share, message box, Request to join |
| Member with a pending request | "Request sent · Pending", estimated share, **Withdraw request** |
| Member with a seat | "You're on this journey", agreed maximum share, **Cancel my seat** (with confirmation) |
| Earlier request declined/withdrawn | Note with the publisher's reply; can send a new request |
| Not enough seats on the chosen part | Warning; choose fewer seats or another part |
| Journey full / cancelled / started / completed / departed | Clear message and a link to find similar journeys; no request button |
| Publisher | Requests list (name, part, seats, message, status), Edit and Cancel |

## 3. Tests

- Database tests: **47 / 47** locally (new: publisher summary visible to visitors with no contact fields).
- Applied to Supabase on 6 Dec 2026 through Claude in Chrome; publisher summaries checked on live data.
- Browser tests as Aditi on live data:
  - **0 stops**, Satara → Pune (Neha): "direct, no stops"; share ₹500; request sent with a message → page showed "Request sent · Pending" (request left in place for the Join Requests part).
  - **1 stop**, Pune → Wai → Mahabaleshwar (Kunal): numbered strip; Pune → Wai share ₹358.49; switching the drop-off to Mahabaleshwar recalculated it to ₹499.99.
  - **2 stops**, Pune → Satara → Karad → Sangli (Kunal): "You're on this journey" with the agreed ₹560 and Cancel my seat.
