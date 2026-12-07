# 13 · Cost estimation and cost splitting (Part 14)

RideH4 shows how the publisher's **estimated** journey cost can be shared. These are estimates only:
RideH4 does not collect, hold or transfer money, and participants settle costs between themselves.

## 1. The demonstration rule: equal sharing

```
estimated contribution per participant = estimated total journey cost ÷ confirmed participants
```

- **Estimated total journey cost:** entered by the publisher when publishing or editing (capped at
  ₹15 per km, Part 8).
- **Confirmed participants:** the publisher **+ one per confirmed passenger seat**. A passenger who
  booked 2 seats counts twice. Pending, rejected, withdrawn and cancelled requests do not count.

Example from the requirements: ₹600, publisher + 2 confirmed passengers = 3 participants →
**₹200 each**.

## 2. Money and rounding

- All amounts are stored and calculated in **integer paise** (₹1 = 100 paise), so there are no
  floating-point errors.
- The equal share is **rounded down to the paise**. The paise left over (always fewer than the
  number of participants) are **added to the publisher's share**.
- Result: the shares always add up to exactly the total, and no passenger is asked for more than an
  exact equal share.
- Example: ₹1,000 ÷ 3 = ₹333.333… → passengers ₹333.33 each, publisher ₹333.34 (₹333.33 × 2 +
  ₹333.34 = ₹1,000.00).
- Shown in Indian format with `formatINR` (₹1,003.33, ₹2,380; paise shown only when not zero).

## 3. Zero participants

The publisher always counts, so a published journey has at least 1 participant: alone, the publisher
carries the whole estimate. The code still guards against division by zero: `splitEqually()` returns
"There is nobody to share the cost with yet." for 0 or invalid participant counts, and the database
function returns no share instead of dividing by zero.

## 4. Where it is calculated and shown

| Piece | File | Role |
| --- | --- | --- |
| Rule (pure TypeScript) | `src/lib/cost/split.ts` | `splitEqually(totalPaise, participants)`, `confirmedParticipants(seats)` |
| Unit tests | `src/lib/cost/split.test.ts` | `npm run test:cost` (9 tests) |
| Database function | `supabase/migrations/20261206060000_cost_split.sql` → `ride_cost_split(ride)` | Same rule on live bookings: total, passenger seats, participants, share, remainder, publisher share |
| Data loader | `getCostSplit()` in `src/lib/db/rides.ts` | Calls the function as the current user |
| Card | `src/components/rides/CostSplitCard.tsx` | "Cost sharing" card on the journey page |

The card shows total estimated cost, confirmed participants (e.g. "publisher + 2 passenger seats"),
estimated contribution per participant, the worked calculation ("₹600 ÷ 3 participants = ₹200
each"), the rounding note when there are left-over paise, what the share would be if one more
passenger joined, and the "estimates only" notice.

**Updates automatically:** the journey page is always rendered fresh from the database, and
`ride_cost_split` counts confirmed seats at that moment. Accepting a request lowers everyone's
estimate; a cancellation raises it again.

**Visibility:** like the seat summary, anyone can see the split of open or full journeys; for
other journeys only the publisher, its passengers and admins.

## 5. How it fits with the distance-based share (Part 6)

Passengers can join **part** of a route. The quote they see and the "most they'll pay" amount stored
when they're accepted come from `estimate_contribution` (Part 6), which divides the cost of each
stretch among the people on that stretch. **When everyone travels the whole route, the two rules give
the same amount** (checked by database test 81). A passenger who travels only part of the route
pays less than the equal split, which the card explains.

## 6. Tests

**Unit tests (`npm run test:cost`, 9/9):** the ₹600 / 3 example; publisher alone; ₹1,000 / 3
rounding with the remainder; shares add up exactly for 12 totals × 1–7 participants (84 cases);
₹1,120 / 2, ₹2,380 / 4, ₹1,000 / 7, ₹500 / 6, 1 paisa / 3, ₹0 / 4; zero, negative, fractional and
NaN participants refused safely; negative or fractional costs refused; participant count never below
1; estimate changing as participants join and cancel.

**Database tests 79–85 (`supabase/tests/database_tests.sql`), run on the live Supabase project
(6 Dec 2026), 7/7:** 79 ₹600 with publisher + 2 passengers = ₹200 each; 80 pending requests not
counted; 81 whole-route passenger's distance share equals the equal split; 82 estimate updates when
a passenger cancels (₹300 each); 83 ₹1,000 among 3 = ₹333.33, publisher ₹333.34, total exact (a
2-seat booking counts as 2); 84 publisher alone carries the whole estimate; 85 visitors see the split
of open journeys only.
