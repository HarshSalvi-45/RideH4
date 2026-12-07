# RideH4 — Find Ride and Search

**Document:** Part 9: Find ride and search functionality
**Version:** 1.0
**Date:** 6 December 2026

## 1. What was built

| Where | What |
|---|---|
| `/find` | Search form + filters + live results from Supabase |
| Homepage "Upcoming journeys" | Now the next 3 open journeys from the database (the old fixed sample cards are no longer used) |
| Homepage hero search | Sends the place names to `/find` |
| `/rides/[id]?from=…&to=…&seats=…` | Journey page highlights the passenger's part and shows their estimated share |

## 2. Search and filters

| Field | Notes |
|---|---|
| Pickup, drop-off | Suggestions from the place list, or any typed place; either can be left empty ("anywhere") |
| Travel date | Optional; today to 90 days ahead |
| Preferred departure time | Optional; results closest to it come first |
| Vehicle (filter) | Any / Car / SUV |
| Seats needed (filter) | 1–4; journeys must have that many free on **every** stretch of your part |
| Leaving after / before (filter) | Departure time range; "after" must be earlier than "before" |

All fields are in one form, so search and filters always work together. The search is kept in the page address, so Back and sharing a link work.

**Validation:** names 2–80 characters with allowed characters only; pickup ≠ drop-off; valid date within range; valid times; time range in order; seats 1–4. Checked in the browser, on the server and in the database.

## 3. How matching works (database function `search_rides`)

Migration `20261206030000_search_rides.sql`:

- A journey matches when your pickup comes **before** your drop-off on its route (start, stops, destination). Searching Pune → Satara finds Pune → Satara → Karad → Sangli.
- Names are compared ignoring capital letters and extra spaces.
- Only **open** journeys that haven't departed appear. **Cancelled, completed, expired and full** journeys never do.
- A journey whose first stretch is full but later stretches have seats still appears for searches on the later stretches.
- Each result includes your part (pickup and drop-off positions), the free seats on your part, and your **estimated share**, calculated by the database.
- It runs with the visitor's or member's own permissions, so Row Level Security still applies.

## 4. Ride cards

Each card shows: departure time and date, "Part of route" badge when you join partway, start → destination, intermediate stops ("via …"), your part highlighted on the route line, free seats on your part, vehicle, distance, the publisher's display name (e.g. "Kunal M."), the estimated trip cost and **your estimated share**. The whole card opens the journey page. Your own journeys are labelled "Your journey".

## 5. Empty states and errors

- No upcoming journeys at all: an invitation to publish one.
- No matches: suggestions for the day before or after, any date, removing filters, the reverse direction and all upcoming journeys.
- Invalid search: fields highlighted with messages.
- Database problem: an error message asking to try again.
- Loading skeleton while results load.

## 6. Tests

Database tests now: **46**, all passing locally (run twice, nothing left behind). New search tests:
35 partial route found (Pune → Satara on Pune → Sangli), 36 Satara → Sangli with share ₹630, 37 wrong direction / off-route not found, 38 vehicle filter, 39 time range filter, 40 seats and date filters, 41 all filters together, 42 full stretch hidden while later stretches still found, 43 cancelled never shown, 44 same pickup and drop-off refused, 45 time range in wrong order refused.

Also fixed: one Part 8 test left a renamed test journey behind; the cleanup now removes it.
