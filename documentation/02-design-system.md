# RideH4 — Design System and Page Layouts

**Project:** RideH4 – A Route-Based Ride-Sharing and Cost-Splitting Platform
**Document:** Part 2: UI/UX design and brand identity
**Version:** 1.0 (draft, awaiting approval)
**Date:** 5 December 2026
**Companion files:** `design/tokens.css` (design tokens) and `design/style-guide.html` (visual reference)

> **Rule for every later part:** this document is the visual identity of RideH4. Pages and components must use these tokens and patterns. Do not add new colours, fonts, shadows or component styles without first updating this document.

---

## Contents

1. Brand identity
2. Colour
3. Typography
4. Spacing, grid and layout
5. Elevation, radius and motion
6. Iconography
7. Components
8. States: loading, empty, success and error
9. Navigation, header and footer
10. Accessibility rules
11. Page layouts (10 pages)
12. Content and voice
13. Implementation notes

---

## 1. Brand identity

| Item | Decision |
|---|---|
| Name | **RideH4**, always written with a capital R and H and no space |
| Tagline | "Share the route. Split the cost." |
| Personality | Trustworthy, calm, precise, premium. Not playful or flashy |
| Logo | A wordmark "Ride" in navy-900 with "H4" in blue-600, set in Sora Bold. Beside it, a simple mark: two route dots joined by a line, inside a navy rounded square (radius 8px) |
| Logo on dark | "Ride" in white, "H4" in blue-200 |
| Minimum logo size | 24px tall; clear space around it at least the height of the "H" |
| Visual motif | **The route line.** A vertical or horizontal line with stop dots, used on the hero, journey cards and ride details. The passenger's own part is drawn in blue-500, the rest in gray-300 |

## 2. Colour

### 2.1 Palette

| Token | Hex | Use |
|---|---|---|
| `--navy-900` | #0B1B3D | Primary brand colour, header, footer, headings, main text |
| `--navy-800` | #13275A | Hover on navy surfaces, hero gradient |
| `--navy-700` | #1C3A7A | Secondary brand fills |
| `--blue-600` | #1F5BD8 | Primary buttons, links, active navigation |
| `--blue-700` | #1A4DB8 | Primary button hover and pressed |
| `--blue-500` | #2F6BED | Focus ring, route line, chart fills |
| `--blue-50` | #EEF3FE | Selected rows, info backgrounds, active chips |
| `--white` | #FFFFFF | Cards and surfaces |
| `--gray-50` | #F5F7FB | Page background |
| `--gray-100` | #EBEEF5 | Subtle fills, skeleton loaders |
| `--gray-200` | #DDE2EC | Borders and dividers |
| `--gray-300` | #C3CCDE | Strong borders, disabled controls |
| `--gray-500` | #5B6478 | Secondary text, captions, placeholder text |
| `--gray-700` | #344054 | Long body text |

### 2.2 Status colours

| Status | Text and icon | Background | Used for |
|---|---|---|---|
| Success | #15803D | #ECFDF3 | Accepted, Completed, Marked paid, success messages |
| Warning | #B45309 | #FFF7E6 | Pending, few seats left, expiring requests |
| Error | #C2261D | #FEF0EF | Rejected, Cancelled, validation errors |
| Info | #1F5BD8 | #EEF3FE | Open, tips, "Simulated" labels |
| Neutral | #5B6478 | #EBEEF5 | Withdrawn, Expired, Draft |

### 2.3 Measured contrast (WCAG 2.1)

| Pair | Ratio | Result |
|---|---|---|
| navy-900 on white | 16.96:1 | AAA |
| white on blue-600 (primary button) | 5.92:1 | AA |
| gray-500 on white | 5.93:1 | AA |
| gray-500 on gray-50 | 5.53:1 | AA |
| success on its tint | 4.76:1 | AA |
| warning on its tint | 4.71:1 | AA |
| error on its tint | 5.27:1 | AA |
| blue-600 on blue-50 | 5.33:1 | AA |
| gray-300 (#C3CCDE) on navy-900 | 10.51:1 | AAA |

### 2.4 Colour rules
- Navy is the brand. Blue is the only accent and is used sparingly, on actions and the passenger's route.
- Each screen has **one** primary (blue) button.
- Never use colour alone to show status. Always add a text label and an icon.
- Status colours are only for status, never for decoration.
- The prototype ships with a **light theme** only. Dark navy appears in the header, hero and footer.

## 3. Typography

| Role | Font | Size (mobile / desktop) | Weight | Line height |
|---|---|---|---|---|
| Display (hero title) | Sora | 30 / 48px | 700 | 1.15 |
| H1 (page title) | Sora | 24 / 36px | 700 | 1.15 |
| H2 (section title) | Sora | 20 / 24px | 600 | 1.35 |
| H3 (card title) | Inter | 18px | 600 | 1.35 |
| Body | Inter | 16px | 400 | 1.55 |
| Body emphasis | Inter | 16px | 600 | 1.55 |
| Small / meta | Inter | 14px | 400 or 500 | 1.5 |
| Caption / labels | Inter | 12px (minimum) | 500 | 1.4 |
| Amount (₹) | Sora | 20–30px | 700 | 1.15, tabular figures |

Rules:
- Use only two typefaces: **Sora** for headings and amounts, **Inter** for everything else.
- Write in sentence case ("Publish a journey", not "Publish A Journey"). No text set in all capitals.
- Keep body lines under 70 characters. Inputs use 16px text so phones do not zoom in.
- Show money as `₹1,003.33` with Indian digit grouping (₹1,00,000) and tabular figures so amounts line up. Prices never break across lines.
- Dates are written as `12 Dec 2026` and times as `8:30 am`, in Asia/Kolkata time.

## 4. Spacing, grid and layout

### 4.1 Spacing scale (4px base)
`4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64`

| Use | Mobile | Desktop |
|---|---|---|
| Page side padding | 16px | 32px |
| Gap between sections | 32px | 48–64px |
| Card padding | 16px | 24px |
| Gap between cards | 12px | 16–24px |
| Gap between form fields | 16px | 20px |
| Label to input | 6px | 6px |

### 4.2 Breakpoints and grid

| Name | Width | Columns | Navigation |
|---|---|---|---|
| Mobile | < 600px | 4 | Top bar with logo and menu; **bottom navigation** for logged-in users |
| Tablet | 600–1023px | 8 | Top bar; bottom navigation in portrait, top links in landscape |
| Desktop | ≥ 1024px | 12 | Full top navigation; sidebar on dashboards |
| Wide | ≥ 1280px | 12 | Content stays at 1200px maximum, centred |

- Design for 360px first, then widen.
- Gutters: 16px on mobile, 24px on desktop.
- Forms sit in one column, at most 560px wide.
- Dashboards on desktop: a 240px sidebar plus a content area.
- Nothing may cause sideways scrolling at 360px. Wide tables become stacked cards on mobile.

## 5. Elevation, radius and motion

| Token | Value | Use |
|---|---|---|
| `--sh-sm` | 0 1px 2px / 1px 3px, navy at 6–8% | Cards at rest, inputs |
| `--sh-md` | 0 4px 12px, navy at 8% | Card hover, dropdowns, sticky bars |
| `--sh-lg` | 0 16px 40px, navy at 14% | Modals, bottom sheets, toasts |
| `--r-sm` 6px | | Chips inside cards, small badges |
| `--r-md` 10px | | Buttons, inputs |
| `--r-lg` 14px | | Cards |
| `--r-xl` 20px | | Modals, hero search panel, bottom sheets |
| `--r-pill` | | Status chips, avatars, toggles |

Motion is short and quiet: 120ms for hovers, 200ms for menus and sheets, 320ms for page-level changes, all with `cubic-bezier(.2,.7,.2,1)`. The single signature motion is the **route line drawing in** on journey details. All motion stops under `prefers-reduced-motion`.

## 6. Iconography

- **Library:** Lucide icons (open source, outline style), stroke width 1.75.
- **Sizes:** 16px inline with small text, 20px in buttons and inputs, 24px in navigation and empty states (48px).
- **Colour:** inherits the text colour. Status icons take the status colour.
- An icon is never the only label on a control unless it has an `aria-label` and a tooltip.

| Meaning | Icon |
|---|---|
| Home | `home` |
| Find ride | `search` |
| Publish ride | `plus-circle` |
| Requests | `inbox` |
| History | `clock` |
| Profile | `user` |
| Admin | `shield` |
| Pickup stop | `circle-dot` |
| Drop-off stop | `map-pin` |
| Intermediate stop | `circle` |
| Seats | `users` |
| Date and time | `calendar`, `clock` |
| Contribution | `indian-rupee` |
| Vehicle | `car` |
| Success, warning, error, info | `check-circle`, `alert-triangle`, `x-circle`, `info` |

## 7. Components

Every component listed here must exist once in the code (for example `components/ui/Button`), and pages must reuse it.

### 7.1 Buttons

| Variant | Look | Use |
|---|---|---|
| Primary | Blue-600 fill, white text; hover blue-700 | The one main action per screen (Search, Publish, Send request, Accept) |
| Secondary | White fill, navy text, gray-300 border; hover gray-50 | Other actions (Edit, Cancel request, Back) |
| Ghost | No fill, blue-600 text; hover blue-50 | Low-emphasis actions inside cards, "View details" |
| Danger | Error-600 fill, white text | Destructive actions after confirmation (Cancel journey, Suspend) |
| Danger outline | Error-600 text and border | The first step of a destructive action |
| On dark | White fill, navy text | Calls to action on the navy hero |
| Outline on dark | Navy-800 fill, white text, light border (gray-300 at 40%); hover navy-700 | The second action next to an "On dark" button on navy sections |
| Ghost on dark | No fill, white text; hover navy-800 | Low-emphasis actions on navy, e.g. "Log in" in the header |

- **Sizes:** large 52px (hero, mobile sticky actions), medium 44px (default), small 36px (tables; touch area still padded to 44px).
- Radius 10px, 16px horizontal padding, 15–16px semibold text, optional 20px icon before the label.
- **States:** hover, pressed (darker, 1px down), focus (3px ring in blue-500 at 40% plus 2px offset), disabled (gray-100 fill, gray-500 text, no shadow), loading (spinner replaces the icon, label stays, button disabled).
- On mobile, the main form action is full width and sits in a sticky bottom bar.

### 7.2 Form fields
- **Text input:** 48px tall, white, 1px gray-200 border, radius 10px, 16px text, 12px side padding.
- **Label** above the field (14px, 500, navy). Required fields are marked with "(required)" in text, not only an asterisk.
- **Helper text** below in 13px gray-500. **Error text** below in 13px error-600 with an `alert-circle` icon, and the border turns error-600.
- **Focus:** border blue-500 and a 3px ring at 25%.
- **Place picker:** an input with a stop icon on the left and type-ahead suggestions from the place list. A swap button (`arrow-up-down`) sits between pickup and drop-off.
- **Stops editor (Publish):** a vertical list of place pickers joined by the route line, with "Add stop", a drag handle and a remove button on each intermediate stop (up to 6).
- **Stepper (seats):** − / value / + buttons, each 44px.
- **Date and time:** native inputs styled like text inputs.
- **Select, checkbox, radio and toggle:** same border, radius and focus rules; toggles are 44 × 24px pills.
- **Segmented control:** used for "Passenger / Publisher" views and filters.
- Validate when a field loses focus and again on submit; scroll to the first error and move focus to it.

### 7.3 Cards
- White, radius 14px, `--sh-sm`, 1px gray-200 border, 16px (mobile) or 24px (desktop) padding.
- Clickable cards lift to `--sh-md` on hover, and the whole card is one link.

**Journey card** (search results, dashboard):
1. Top row: departure time (Sora 20px) and date, with a status chip on the right.
2. A **mini route line**: origin, intermediate stops and destination, with the passenger's part highlighted in blue.
3. Meta row: seats free on your part (`users`), vehicle (`car`) and distance.
4. Bottom row: publisher avatar, name and rating on the left; **estimated contribution** (Sora 24px, labelled "Your share") on the right.

**Stat card** (dashboards): label (14px, gray-500), value (Sora 30px), change or note (13px).

### 7.4 Route timeline (signature component)
- A vertical line with stops. Pickup is a filled blue dot, drop-off is a blue `map-pin`, other stops are hollow gray dots.
- The passenger's segment is a 4px blue-500 line; other segments are 2px gray-300 lines.
- Each stop shows its name, planned time, and the km to the next stop.
- On ride details, each segment also shows free seats (e.g. "2 of 3 seats free").

### 7.5 Seat indicator
A row of small seat icons per segment: filled navy for booked, outlined for free, blue for "your seat". Always followed by text, e.g. "2 seats free".

### 7.6 Status chips

| Status | Colour | Icon |
|---|---|---|
| Open | Info | `circle-dot` |
| Full | Neutral | `users` |
| Pending | Warning | `clock` |
| Accepted | Success | `check` |
| Rejected | Error | `x` |
| Withdrawn, Expired | Neutral | `minus-circle` |
| Cancelled | Error | `ban` |
| Started | Info | `navigation` |
| Completed | Success | `check-circle` |
| Simulated | Info, outlined | `flask-conical` |

Chips: pill shape, 24–28px tall, 12–13px semibold text, a 14px icon and a sentence-case label.

### 7.7 Cost split table
- Columns: Person, Travelling, Km, Share. Rows: publisher first, then passengers (other passengers shown as "Passenger 2" to passengers; full names shown to the publisher).
- The total row is bold and must equal the trip cost.
- An info note sits under it: "Simulated – no real money. Your share can only go down as others join."
- On mobile it becomes a stacked list.

### 7.8 Feedback components
- **Alert (inline):** a tinted background in the status colour, a 4px left border, an icon, a title and text, and an optional action and close button.
- **Toast:** bottom centre on mobile, bottom right on desktop; white, `--sh-lg`, a status icon, 4 seconds, can be dismissed, with an "Undo" action where possible. It is announced with `aria-live="polite"`.
- **Modal:** centred dialog on desktop (max 480px) and **bottom sheet** on mobile. It has a title, body and actions (primary on the right on desktop, full-width stacked on mobile). Focus stays trapped inside and Esc closes it.
- **Confirmation:** destructive actions always ask first, name the effect ("3 passengers will be notified") and use the danger button.

### 7.9 Other components
Avatar (initials on navy-700, 32/40/64px), tabs (underline in blue-600), pagination, breadcrumb (desktop only), tooltip, badge counter (blue-600, white number) and a divider.

## 8. States: loading, empty, success and error

Every page that loads data must design all four states.

| State | Pattern |
|---|---|
| **Loading** | Skeletons that match the final layout (gray-100 blocks with a soft shimmer); buttons show an inline spinner. A spinner alone is never used for a whole page. Skeletons appear only after 300ms, to avoid flicker |
| **Empty** | A centred 48px outline icon in gray-500, a title (H3), one sentence explaining why, and a primary action, e.g. "No journeys match Pune → Satara on 12 Dec. Try another date or get notified." |
| **Success** | A toast for small actions (request sent); a full success panel with a `check-circle` for completed flows (journey published), with next actions |
| **Error** | Field errors beside fields; an inline error alert for failed page sections with a "Try again" button; a full-page error for 404, 403 and 500 with plain words and a link home. Never show technical error codes alone |
| **Offline** | A slim warning bar under the header: "You're offline. Changes will not be saved." |
| **Simulated** | Every simulated feature shows the outlined "Simulated" chip |

## 9. Navigation, header and footer

### 9.1 Header (all pages)
- Navy-900 background, 64px tall, sticky, with a 1px navy-800 bottom border.
- **Logged out:** logo, "Find a ride", "Publish a ride", "How it works", then "Log in" (ghost on dark) and "Sign up" (on-dark button).
- **Logged in, desktop:** logo, Find, Publish, Requests (with badge), History, then notifications bell (with badge) and an avatar menu (Dashboard, Profile, Admin if allowed, Log out).
- **Mobile:** logo on the left, bell and a menu button on the right. The menu opens as a full-height panel from the right.

### 9.2 Bottom navigation (logged-in, mobile and tablet portrait)
Five items with icon and label: **Home, Find, Publish (centre, raised blue circle), Requests, History**. White background, top border, 64px tall plus the device's safe area. The active item is blue-600.

### 9.3 Page header (inside every page)
A breadcrumb (desktop only), H1 title, one-line description in gray-500, and the page's main action on the right on desktop (moving below the title on mobile).

### 9.4 Footer
Navy-900, three columns on desktop (one column stacked on mobile): logo and tagline; links (How it works, Safety, Privacy, Terms, Contact); and the demo notice: "RideH4 is a college demonstration prototype. All users and journeys are fictional." Copyright line in 13px.

## 10. Accessibility rules

1. Every text and background pair must reach at least 4.5:1 (3:1 for large text and icons). Measured pairs are in section 2.3.
2. Touch targets are at least 44 × 44px, with 8px between targets.
3. A visible focus ring on every interactive element; never remove outlines.
4. The page works fully with a keyboard, in a logical tab order; a "Skip to content" link is first.
5. Every form field has a visible label linked to it; errors are linked with `aria-describedby`.
6. Status always has text plus an icon, never colour alone.
7. The route timeline has a text version for screen readers ("Pickup Pune 8:30 am, then Satara, drop-off Satara at 10:45 am").
8. Live updates (toasts, request counts) use `aria-live`.
9. Text can be zoomed to 200% without loss of content.
10. Pages use landmarks (`header`, `nav`, `main`, `footer`) and one H1 each.

## 11. Page layouts

Each layout lists the **mobile** order first (top to bottom) and then how it changes on **desktop**. All pages use the header, page header and footer from section 9.

### 11.1 Homepage (`/`)
**Mobile:**
1. Navy hero: title "Share the route. Split the cost.", one supporting line, and a **search panel** card (pickup, drop-off with swap, date, seats, full-width "Find a ride" button). Below it, a secondary link "or publish your journey".
2. "How it works": 3 steps with icons (Publish your route → Passengers on the way join → Split the cost fairly).
3. "Why partial routes matter": the route-line illustration, Pune → Satara → Karad → Sangli, showing one passenger getting off at Satara.
4. "Upcoming journeys": 3 sample journey cards and "See all".
5. Cost-splitting explainer with the worked example as a small table.
6. Demo notice band and footer.

**Desktop:** the hero splits into two columns, with the title and text on the left and the route illustration on the right; the search panel becomes a horizontal bar across the bottom of the hero. "How it works" becomes 3 columns; journey cards a 3-column grid.

### 11.2 Login (`/login`)
**Mobile:** logo, H1 "Welcome back", email or mobile, password (with show/hide), "Forgot password?", primary "Log in", a divider, then a **sample accounts** box (Passenger, Publisher, Admin) that fills the form on tap, and "New here? Create an account".
**Desktop:** a centred 440px card on the gray-50 background, with a navy side panel on the left (≥ 1024px) showing the tagline and route illustration.
**States:** wrong details (inline error alert at the top of the form, fields keep their values), loading button, suspended account (error alert explaining why).

### 11.3 Registration (`/register`)
**Mobile:** H1 "Create your account", full name, email, mobile (with fixed +91 prefix), password (with strength hint), confirm password, a checkbox agreeing to the demo terms, primary "Create account", and a link to log in.
**Desktop:** the same split layout as login.
**States:** field-level validation; "Email already registered" with a link to log in; on success, go to the dashboard with a welcome toast.

### 11.4 User dashboard (`/dashboard`)
**Mobile:**
1. Greeting "Good morning, Aditi" and a segmented control: **As passenger / As publisher**.
2. Quick actions: two large buttons, "Find a ride" and "Publish a ride".
3. "Next trip" highlight card with the route timeline and status.
4. Stat cards in 2 columns: upcoming trips, pending requests, seats offered, total shared (simulated).
5. "Needs your attention": pending requests to answer, or requests awaiting a reply.
6. Notifications preview (last 3).

**Desktop:** a 240px sidebar (Dashboard, Find, Publish, My journeys, Requests, History, Profile) and content in a 12-column grid: next trip (8 columns) beside attention items (4 columns); stats in a row of 4.
**Empty:** a new user sees a welcome card with the two quick actions and a short "How RideH4 works".

### 11.5 Publish ride (`/publish`)
A **3-step form** with a progress indicator at the top ("Step 1 of 3: Route").
1. **Route:** origin, intermediate stops (Add stop, reorder, remove), destination. A live route timeline preview below with segment km and total km.
2. **Details:** date, departure time, passenger seats (stepper 1–6), vehicle type (segmented: Car / SUV), preferences (toggles) and notes.
3. **Cost and review:** suggested cost (₹10/km) with an edit field and the maximum shown; an example split table; a full summary; primary "Publish journey".

**Mobile:** one step per screen with a sticky bottom bar (Back / Next).
**Desktop:** the form in an 8-column area with a 4-column sticky **summary card** on the right (route, time, seats, cost) that updates live.
**States:** inline validation on each step; a full success panel ("Your journey is live") with "View journey" and "Share link"; a draft is kept if the user leaves.

### 11.6 Find ride (`/find`)
**Mobile:**
1. A compact search summary bar ("Pune → Satara · 12 Dec · 1 seat") that expands to edit.
2. A filter and sort row (chips: Time, Max share, Vehicle; Sort: Best match). Filters open in a bottom sheet.
3. Results count and a "Partial-route matches included" info line.
4. A list of journey cards (exact matches first, then "Near your stops").
5. "Load more".

**Desktop:** a 280px filter sidebar on the left, results on the right (one column of wide cards, since the route line needs width).
**States:** skeleton cards while loading; empty state with nearby dates as chips; error alert with "Try again".

### 11.7 Ride details (`/rides/[id]`)
**Mobile:**
1. Header strip: date, departure time, status chip, and "Simulated" chip.
2. **Route timeline** (the signature component) with the passenger's part highlighted and seats free per segment.
3. Your share card: the contribution amount in large type, "Your share can only go down", and a link "See how it's split" (opens the split table).
4. Publisher card: avatar, display name, rating, number of journeys, preferences (no phone or email).
5. Journey details: vehicle, seats, notes.
6. Sticky bottom bar: share on the left, **"Request to join"** primary button on the right. For the publisher, this bar shows "Edit" and "View requests" instead.

**Desktop:** two columns. The timeline and details on the left (8 columns); on the right (4 columns) a sticky card with your share, seats requested (stepper), message field and the request button.
**States by viewer:** visitor (log in to request), passenger with a pending request (warning alert "Request sent – waiting for the publisher" with Withdraw), accepted (success alert and the full split), full (button disabled, "Full on your part of the route"), cancelled (error alert, no actions).

### 11.8 Join requests (`/requests`)
Tabs at the top: **Received** (as publisher) and **Sent** (as passenger), each with counts.
**Received, mobile:** grouped by journey (journey header with route and date). Each request card shows passenger avatar, name and rating, their segment on a mini route line, seats, message, contribution, time sent, and **Accept** (primary) and **Reject** (secondary) buttons. Seats left per segment are shown above the list.
**Sent, mobile:** request cards with the status chip, journey summary and the right action (Withdraw while pending, Cancel seat once accepted).
**Desktop:** journeys listed on the left (4 columns) and the selected journey's requests on the right (8 columns).
**States:** accept loading on the button; conflict error "Not enough seats on Satara → Karad", with the request left unchanged; empty ("No requests yet. Share your journey link to get passengers.").

### 11.9 Ride history (`/history`)
**Mobile:** segmented control: **All / As passenger / As publisher**; a filter for status and month; a list of compact history cards grouped by month (date, route, role, status chip, final share or total collected, simulated paid status). Tapping opens a summary with the final split and the rating action.
**Desktop:** a table with columns for Date, Route, Role, Seats, Share, Status and Actions, sortable, with pagination; the summary opens in a side panel.
**Empty:** "No past journeys yet" with "Find a ride".

### 11.10 Admin dashboard (`/admin`)
**Desktop first** (admin use), still usable on tablet and phone.
1. A sidebar: Overview, Users, Journeys, Requests, Places and distances, Settings, Activity log, Reset sample data.
2. **Overview:** 5 stat cards (users, open journeys, pending requests, completed journeys, total simulated contributions); a bar chart of journeys per day (last 14 days); a list of top routes; the latest activity.
3. **List pages:** a search box, filter chips and a table with row actions (View, Suspend, Remove). Destructive actions use a confirmation modal with a required reason.
4. **Settings:** a form (near-stop radius, request time limit, cost per km, maximum cost per km) with "Save" and the last-changed note.
5. **Activity log:** a timeline of who did what and when.

**Mobile:** the sidebar becomes a top select menu; tables become stacked cards.
An "Admin" chip sits in the header on every admin page so it is clear which mode you are in.

## 12. Content and voice

- Plain, friendly and direct, in "you" form: "Your share", "Send request".
- Buttons start with a verb: "Find a ride", "Publish journey", "Accept request".
- Say what will happen: "Accepting will reserve 1 seat from Pune to Satara."
- Error messages say what went wrong and how to fix it, never blaming the user.
- Use "journey" for what a publisher posts and "trip" for a passenger's own part of it.
- Mark sample data clearly ("Sample journey").

## 13. Implementation notes

- Global CSS loads `design/tokens.css`; components use only the semantic aliases (`--text`, `--surface`, `--primary` and so on).
- Recommended: Tailwind CSS configured from these tokens, or CSS modules that read the variables. Do not mix both.
- Build the shared components (section 7) and the layout shell (section 9) before any page.
- Check each page at 360px, 768px and 1280px before calling it done.
- `design/style-guide.html` shows the palette, type, components, states and a wireframe of each page. Keep it up to date when this document changes.

---
*End of Part 2. The design system and page layouts are ready for approval. No application pages have been built yet.*
