# 17 · Integration review and UI polish (Part 18)

Review date: 6 Dec 2026, on the local website (`npm run dev`) against the live Supabase project.

## How it was checked
1. **Link crawl** (signed in as Aditi): 27 start pages plus every internal link found on them, 50 URLs in all.
   Every page returned 200 with no error text; only the deliberate `/nope` returned the 404 page.
2. **Mobile check** at 390 px wide on 16 pages: no sideways scrolling after the fixes below.
3. **Full workflow in the browser** with two sample accounts (described below).
4. **Automated tests**: matching 20/20, cost split 9/9, TypeScript check clean, database tests 128/128 locally
   (Part 17 admin tests also passed live).

## End-to-end workflow (all passed)
| Step | Who | Result |
|---|---|---|
| Register with an empty form | visitor | every field shows its own error message |
| Open `/admin` while logged out | visitor | sent to login with "Please log in to continue" |
| Publish Pune → Satara → Karad, 20 Dec, ₹1,700 | Aditi | 4-step form, review, published, "Your journey is live" |
| Log in, return to the search | Kunal | `next` link kept; new journey listed as Compatible |
| Request Pune → Satara, with a message | Kunal | "Request sent", Pending, Withdraw available |
| Notification + accept | Aditi | "New request to join" → Requests → Accept; seat booked, share ₹570 |
| Seats and cost split | Aditi | Pune→Satara 1 occupied / 2 free; ₹1,700 ÷ 2 = ₹850 |
| Confirm journey | Aditi | status Confirmed, timeline updated |
| Cancel journey | Aditi | seats released, reason saved |
| Notifications + history | Kunal | accepted, confirmed, cancelled notifications; history → Cancelled with "₹570 (not due)" |
| Admin access as a member | Aditi | `/admin` redirects to the dashboard ("no access") |

The test journey stays in the live data as a cancelled journey (its description was then removed in the admin test).

Administrator password: reset on 6 Dec 2026 and saved as `SEED_ADMIN_PASSWORD` in `.env.local` (private, not committed).

## Problems found and fixed
| Problem | Fix |
|---|---|
| **Publish form skipped the review**: clicking "Next: Review" also published the journey (React reused the button and changed it to a submit button during the click). | Separate `key`s for the Next and Publish buttons (`PublishForm.tsx`). Re-tested: it stops at Review. |
| Homepage scrolled sideways on phones (cost table forced the grid wider). | `grid-cols-[minmax(0,1fr)]` on that section; the table scrolls inside its card. |
| Journey page scrolled sideways on phones (status timeline). | Timeline wraps; step icons hidden below 640 px. |
| Small scrollbar arrows under the History and Admin tab bars on Windows. | Tab bars use `overflow-y-hidden` with an inset underline. |
| Cancelled journey still showed the Seats and Cost sharing cards, and a passenger saw a "Your contribution" quote. | Hidden for cancelled journeys; the quote shows only while the journey can be joined or for a passenger with a seat. |
| History not in the main navigation. | "History" added to the member navigation (desktop and mobile menu). |
| "See all" and dashboard help links were 20 px tall (hard to tap). | 44 px tap targets. |
| Five copies of the same empty-state markup. | One shared `EmptyState` component, used by Find, Requests, History, Notifications and Admin. |
| Account status badge was hand-made in the admin table. | `StatusChip` now has Active / Suspended. |
| Admin search box used its own styles. | Uses the standard input and button styles. |

## Removed (unused)
- `src/components/journeys/SampleJourneyCard.tsx` and `src/lib/sample-data.ts` (hardcoded journeys from Part 4, replaced by database queries in Part 9). `HeroSearch` now imports `PLACES` from `src/lib/places.ts`.
- `src/components/layout/UpcomingFeature.tsx` (placeholder for pages that are now built).

## Design consistency (checked)
- Typography: Sora headings, Inter body text, from `next/font` in `layout.tsx`. No other fonts.
- Colours: only the theme tokens in `globals.css`. No new colours were added.
- Status: `StatusChip` (label, colour and icon) for journeys, requests and accounts. Status is never shown by colour alone.
- Loading: root `loading.tsx` skeleton, plus dedicated skeletons for Dashboard and Find. Buttons show a spinner while saving.
- Empty states: the shared `EmptyState`, plus compact `SectionEmpty` in dashboard cards.
- Errors: `friendlyDbError` messages in `Alert` boxes; field errors under each input.
- Success messages: published, updated, cancelled, confirmed, password changed, logged out, admin actions.
- Accessibility: skip link, `aria-current` on navigation and tabs, labelled icon buttons, 44 px controls, visible focus rings, `role="status"` on updates.

## Module status
| # | Module | Status |
|---|---|---|
| 1 | Homepage | Works (live upcoming journeys, search, info sections) |
| 2 | Registration and login | Works (validation, sample tiles, `next` redirect, logout, suspended message) |
| 3 | User profiles | Works (name and mobile only) |
| 4 | Dashboard | Works |
| 5 | Publish Ride | Works (review-step bug fixed) |
| 6 | Find Ride | Works |
| 7 | Ride details | Works |
| 8 | Intermediate destinations | Works (stops, part-of-route seats and shares) |
| 9 | Route matching | Works |
| 10 | Join requests | Works |
| 11 | Seat management | Works |
| 12 | Cost estimation | Works |
| 13 | Journey status | Works |
| 14 | Notifications | Works |
| 15 | Ride history | Works |
| 16 | Admin dashboard | Works: logged in as the administrator, all 5 tabs load, "Remove description" on the test journey worked and appeared in the Admin log |

## Still incomplete or not verified
- **Production build** (`npm run build`): not run. The helper machine can't build the Windows copy of the project. The type check passes and every page compiled in the dev server.
- **Account creation**: the full sign-up flow was tested in Part 5, not repeated (it would create another live account).
- **Speed**: the first visit to each page is slow in development mode (2–15 s while Next.js compiles it). A production build is much faster.
- **Two cost figures**: a passenger's share is distance-based (for example ₹570 for Pune → Satara), while the Cost sharing card shows the equal split (₹850). This is by design (Parts 6 and 14) and the card explains it, but it is worth mentioning in the presentation.
