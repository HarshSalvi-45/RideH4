# 10 · Route compatibility matching algorithm (Part 11)

RideH4 decides whether a published journey suits a passenger with a **transparent, rule-based
algorithm**. It does not use machine learning, GPS, map services or road-distance calculations.
Every result comes with a plain-English reason for each rule, so anyone can see why a journey was
or wasn't suggested.

| Item | Where |
| --- | --- |
| Algorithm (pure TypeScript, no imports) | `src/lib/matching/match.ts` |
| Automated tests (19 cases) | `src/lib/matching/match.test.ts` → `npm run test:matching` |
| Database loading and estimates | `src/lib/db/matching.ts` (`matchRides`) |
| Find page groups and explanations | `src/app/find/page.tsx`, `src/components/find/MatchExplanation.tsx` |
| Predefined places and districts | `src/lib/places.ts` (20 sample places in Maharashtra) |

## 1. Inputs

**Passenger request:** pickup place, drop-off place, date (optional), preferred time (optional),
seats needed (1–4). Flexibility on time is 60 minutes.

**Journey:** start, ordered intermediate stops (each with the publisher's stated km from the start
and an optional planned time), destination, date, departure time, status, and free seats on every
stretch, taken from the database function `ride_segment_seats`, which joining also uses.

A route is a list of positions: `0` = start, `1…n` = stops, `n+1` = destination. A **stretch** is
the part between two positions next to each other.

## 2. Normalised place names

Before anything is compared, names are normalised: accents removed, lower case, punctuation removed,
spaces collapsed. Then a short alias list is applied:

| Typed | Treated as |
| --- | --- |
| `  SATARA `, `Satara.` | satara |
| Poona | pune |
| Bombay | mumbai |
| Aurangabad, Sambhajinagar | chhatrapati sambhajinagar |
| Ahilyanagar, Ahmadnagar, Nagar | ahmednagar |
| Karhad | karad |
| Lonavla | lonavala |

## 3. The rules (checked in this order)

Each rule gives one status: **pass**, **partial** (needs checking with the publisher), **fail**,
or **info** (shown for understanding only, never affects the verdict).

| # | Factor | Pass | Partial | Fail |
| --- | --- | --- | --- | --- |
| 0 | Journey open | Status open or full and not yet left | – | Cancelled, started, completed, or departure time has passed |
| 1 | Starting location | Pickup is the start or an intermediate stop | Pickup isn't on the route, but a route place (before the destination) is in the **same district** | Pickup isn't on the route and nothing is nearby, or the pickup is the journey's destination |
| 2 | Destination | Drop-off is the destination **or an intermediate stop** | Drop-off isn't on the route, but a place after the pickup is in the same district (the first one is used, giving the shortest part) | Not on the route, or it is the journey's start |
| 3 | Order of places | Pickup comes before drop-off | – | Wrong direction (drop-off is reached first), or same place |
| 4 | Route overlap | *info:* how many stretches are shared, e.g. "1 of 3 stretches, about 112 of 235 km (48%)" | | |
| 5 | Travel date | Same day | One day before or after | Two or more days apart |
| 6 | Departure time | Pickup time within 60 min of the preferred time | Within 2 h, or the stop has no planned time | More than 2 h apart |
| 7 | Seats | Free seats on **every** stretch of the passenger's part ≥ seats needed | – | Too few seats on at least one stretch (the stretch is named) |

The pickup time is the journey's departure time if the pickup is the start, otherwise the planned
time the publisher gave for that stop. No date or no preferred time means that rule is shown as
info and doesn't count against the journey.

## 4. Verdict

```
any check failed          → Not compatible
otherwise, any partial     → Potentially compatible
otherwise                  → Compatible
```

The summary line is the first failed reason (not compatible), the partial reasons (potentially
compatible), or a short confirmation (compatible). Results are ranked Compatible → Potentially
compatible → Not compatible, then by date and time.

## 5. How Find Ride uses it

When **both** pickup and drop-off are entered, the Find page:

1. Loads open or full upcoming journeys from the database (Row Level Security applies). If a date
   is chosen it loads that date ± 1 day. Vehicle type and the "leave after/before" range are hard
   filters, applied in the query.
2. Loads free seats per stretch for each candidate with `ride_segment_seats`.
3. Classifies each journey with `matchJourney`.
4. Asks the database (`estimate_contribution`) for the estimated share on journeys that could work.
5. Shows **Compatible** and **Potentially compatible** cards, each with a verdict badge and a
   "Why" panel listing every check, then a collapsible **"Why N other journeys don't match"** list.

With only one place, or none, the page keeps the Part 9 browse search (`search_rides`).
Requesting to join still goes through the database function `request_to_join`, which re-checks
seats on the server: the matcher only suggests, it never books.

## 6. Worked examples

Journey: **Pune → Satara → Karad → Sangli**, 10 Dec, 7:00 am, stops at 9:00 and 10:00, 3 seats free.

| Request | Verdict | Main reason |
| --- | --- | --- |
| Pune → Sangli, 10 Dec, 7:00 | Compatible | Exact route |
| Pune → Satara | Compatible | Satara is an intermediate stop (1 of 3 stretches) |
| Satara → Karad, 9:15 | Compatible | Pickup around 9:00 am at Satara |
| Sangli → Pune | Not compatible | Sangli is where the journey ends (reverse route) |
| Kolhapur → Sangli | Not compatible | Kolhapur isn't on this route |
| Wai → Sangli | Potentially compatible | Wai is in Satara district, like the Satara stop |
| Karad → Satara | Not compatible | Wrong direction |
| Pune → Sangli on 9 Dec | Potentially compatible | Leaves the day after your date |
| Pune → Sangli on 13 Dec | Not compatible | 3 days apart |
| Pune → Sangli at 6:00 pm | Not compatible | 11 h from your time |
| 4 seats | Not compatible | Only 3 seats are free |
| Journey full on Karad → Sangli, asking Pune → Karad | Compatible | Seats only checked on your own stretches |

## 7. Limitations (honest list)

- **No road distance.** Distances are the publisher's stated km (the publish form only *suggests*
  straight-line × 1.2). Overlap percentages are therefore approximate.
- **"Nearby" means same district.** Two places in one district can still be far apart (for example
  Lonavala and Baramati), and places just across a district border are not treated as nearby.
- **Only predefined places have districts.** A place typed that isn't in the 20-place list can only
  match exactly by name.
- **Limited aliases.** Only the spellings listed above are recognised; other misspellings won't match.
- **Times are only known at the start and at stops with a planned time.** Otherwise the result is
  "potentially compatible" rather than a guessed time. Arrival times aren't checked.
- **Fixed thresholds.** 60 min / 2 h for time and ±1 day for date are chosen for the demonstration
  and are not user-adjustable.
- **No detours.** A pickup off the route is never added to the route automatically; the passenger is
  told to ask the publisher.
- **Prototype scale.** Candidates are loaded and checked on the server (up to 100 per search). A real
  service would move more of this into the database and use a road-network service.

## 8. Running the tests

```
npm run test:matching
```

Needs Node 22.6 or newer (uses Node's built-in TypeScript support and test runner). The tests use
sample data only and need no database. Cases covered: exact route, intermediate destination,
pickup at a stop, reverse route, different starting point, same-district start and destination,
incorrect stop order, travel dates (same, ±1, +3), no date, departure times (1 h, 2 h, far),
stop without a planned time, no seats, seats per stretch, too many seats, cancelled and departed
journeys, name normalisation and aliases, same pickup and drop-off, and ranking.
