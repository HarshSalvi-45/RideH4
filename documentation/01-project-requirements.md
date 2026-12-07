# RideH4 — Project Requirements Document

**Project:** RideH4 – A Route-Based Ride-Sharing and Cost-Splitting Platform
**Type:** College demonstration prototype
**Document:** Part 1: Project identity, scope and requirements
**Version:** 1.0 (draft, awaiting approval)
**Date:** 5 December 2026

---

## Contents

1. Problem statement
2. Proposed solution
3. Project objectives
4. Scope
5. User roles
6. Key concepts and rules
7. Functional requirements
8. Non-functional requirements
9. User workflows
10. Journey and request states
11. Project limitations
12. Acceptance criteria
13. Sample data plan
14. Open decisions for approval

---

## 1. Problem statement

Many people travel between the same cities on the same days, for example Pune to Satara, Karad, Kolhapur or Sangli for work, study or family visits. Most private vehicles on these routes carry one or two people and leave seats empty. Passengers who need only part of a route face these problems:

- **No easy way to find a compatible trip.** Existing coordination happens through messaging groups and word of mouth. A traveller going from Pune to Satara rarely learns that someone is driving from Pune to Sangli, even though Satara lies on that route.
- **Exact-match searching misses partial routes.** Simple listings match only the same start and end city, so they miss journeys where the passenger's trip is one part of a longer route.
- **Unclear and unfair cost sharing.** Drivers and passengers usually agree on a flat amount. A person riding 110 km often pays the same as one riding 240 km, or the driver ends up carrying most of the cost.
- **No seat control.** When several people show interest through informal channels, the driver cannot easily see which seats are free on which part of the route, and overbooking happens.
- **No structured accept or reject step.** Requests, confirmations and cancellations are scattered across chats, with no single record of who is travelling.

## 2. Proposed solution

RideH4 is a web application where:

1. A **publisher** creates a journey as an ordered list of stops (origin, intermediate stops, final destination), with a departure time, a number of passenger seats and an estimated total trip cost.
2. A **passenger** searches by their own pickup and drop-off places and date.
3. The system's **route-compatibility engine** returns journeys whose route contains the passenger's pickup before their drop-off, with seats free on every segment between them.
4. The passenger sees an **estimated contribution** worked out by the **segment-based cost-splitting** method: each part of the route costs a share of the total in proportion to its distance, and that share is divided among the people in the vehicle on that part.
5. The passenger **sends a request to join**. The publisher **accepts or rejects** it. Seats are updated **atomically** so that overbooking cannot happen.
6. Both sides see the confirmed passenger list, each person's segment and each person's contribution. Payment is recorded only as **simulated** status.

Because this is a demonstration prototype, all users and journeys are fictional, and no real payment, GPS or meetup takes place.

## 3. Project objectives

| # | Objective | How it is met |
|---|---|---|
| O1 | Allow users to publish planned journeys | Publish form with ordered stops, time, seats and cost (FR-J) |
| O2 | Allow passengers to search for available journeys | Search by pickup, drop-off, date and seats (FR-S) |
| O3 | Identify compatible routes | Route-compatibility engine (FR-R) |
| O4 | Support intermediate destinations | Ordered stop lists; partial-route matching (FR-J, FR-R) |
| O5 | Allow passengers to request to join journeys | Join requests (FR-Q) |
| O6 | Allow publishers to accept or reject requests | Request inbox with accept and reject actions (FR-Q) |
| O7 | Manage passenger seats | Seat capacity per segment with atomic updates (FR-T) |
| O8 | Estimate and divide journey costs | Segment-based cost splitting (FR-C) |

## 4. Scope

### In scope
- Account registration and login with sample accounts.
- Publishing, editing and cancelling journeys with intermediate stops.
- Searching for and matching journeys, including partial routes.
- Join requests, accepting, rejecting, withdrawing and cancelling.
- Seat management for each segment of the route.
- Estimating costs and splitting them by segment.
- Dashboards for publishers, passengers and an administrator.
- Simulated contribution status (pending, marked as paid).
- In-app notifications.
- A sample data set of Maharashtra routes and fictional users.

### Out of scope
- Real payments, UPI, wallets or payment gateways.
- Live GPS tracking, live location sharing or navigation.
- Real transport dispatch, commercial taxi service or driver hiring.
- Arranging real meetups between strangers.
- Identity checks against government documents, or licence and vehicle verification.
- SMS or email delivery to real phone numbers or addresses.
- Native Android or iOS apps. The prototype is a responsive web app.
- Live traffic, live routing APIs and map tiles. Distances come from a fixed sample table.

## 5. User roles

| Role | Description | Main permissions |
|---|---|---|
| **Visitor** | Not logged in | View the landing page and search results (contributions shown, publisher details hidden); register; log in |
| **Passenger** | Registered user looking for a seat | Search; view journey details; send, withdraw and cancel requests; view own trips and contributions; rate after the trip |
| **Publisher** | Registered user offering seats on a planned journey | Publish, edit and cancel own journeys; accept and reject requests; view the passenger list and cost split; mark a journey completed |
| **Administrator** | Demonstration operator | View all users, journeys and requests; suspend users; remove journeys; manage the list of places and distances; view reports and the activity log |

A single registered account can act as both passenger and publisher. The role depends on the action. A user can never request a seat on their own journey.

## 6. Key concepts and rules

### 6.1 Places and route
- A **place** is a named location from the RideH4 place list (city or town, with sample coordinates).
- A **route** is an ordered list of at least 2 and at most 8 places: `S0 (origin) → S1 … → Sn (destination)`.
- A **segment** is the stretch between two consecutive stops, `Si → Si+1`. Each segment has a distance in km taken from the fixed distance table.

### 6.2 Route compatibility
A passenger trip `pickup P → drop-off D` is **compatible** with a journey when all of the following are true:

1. P and D both match stops on the route. A match is the same place, or, if near-stop matching is turned on, a place within the configured radius of a stop (default 10 km).
2. The pickup stop comes **before** the drop-off stop in the route (`index(P) < index(D)`).
3. The journey status is **Open**.
4. The journey's departure falls on the searched date and inside the searched time window, if one was given.
5. On **every segment** from P to D, free seats ≥ seats requested.
6. The searcher is not the publisher and has no active request on the same journey.

**Example.** The journey is Pune → Satara → Karad → Sangli.

| Passenger trip | Result | Reason |
|---|---|---|
| Pune → Satara | Compatible | Both stops are on the route, in order |
| Satara → Sangli | Compatible | Both stops are on the route, in order |
| Pune → Sangli | Compatible | Full route |
| Sangli → Pune | Not compatible | Wrong direction |
| Pune → Kolhapur | Not compatible | Kolhapur is not on the route |
| Pune → Satara, 4 seats | Not compatible | Only 3 seats free |

**Ranking of results:** exact stop matches first, then near-stop matches; within each group, the closest departure time first, then the lowest estimated contribution.

### 6.3 Seats
- The publisher sets **passenger seats** (1–6). The publisher's own seat is not counted.
- Seats are tracked **per segment**. A passenger riding Pune → Satara takes a seat only on segment 1. That seat is free again for someone riding Satara → Sangli.
- Accepting a request reserves seats on every segment in the passenger's range in **one atomic operation**. If any segment no longer has room, the accept fails and nothing changes.

### 6.4 Segment-based cost splitting
- The publisher enters an **estimated total trip cost** (fuel plus tolls). If none is entered, the app suggests one as `total km × cost-per-km setting` (sample default ₹10/km), clearly marked as an estimate.
- **Segment cost** = total cost × segment km ÷ total route km.
- Each segment cost is **divided equally** among everyone in the vehicle on that segment: the publisher plus the confirmed passengers on that segment.
- A **passenger's contribution** is the sum of their shares across the segments they travel. A request for several seats pays one share per seat.
- The publisher's share is whatever remains, so the shares always add up exactly to the total cost.
- All money is in **integer paise**. Each division rounds down to the paisa, and any leftover paise go to the publisher's share.
- **Estimate versus final:** a passenger's contribution can only go **down** as more people join, never up. The amount shown when the request is accepted is the passenger's **maximum**. The final split is fixed when the journey starts or is marked completed.
- Platform commission: **none** in this prototype.

**Worked example (sample distances).** The journey is Pune → Satara (112 km) → Karad (53 km) → Sangli (73 km), 238 km in all. Estimated cost is ₹2,380. Passenger A rides Pune → Sangli; passenger B rides Pune → Satara.

| Segment | Km | Segment cost | People in the vehicle | Share each |
|---|---|---|---|---|
| Pune → Satara | 112 | ₹1,120.00 | Publisher, A, B (3) | ₹373.33 (publisher ₹373.34) |
| Satara → Karad | 53 | ₹530.00 | Publisher, A (2) | ₹265.00 |
| Karad → Sangli | 73 | ₹730.00 | Publisher, A (2) | ₹365.00 |

Contributions: A = ₹1,003.33, B = ₹373.33, publisher = ₹1,003.34. These add up to ₹2,380.00 exactly.

## 7. Functional requirements

Priority: **M** = must have, **S** = should have, **C** = could have.

### 7.1 Accounts (FR-A)
| ID | Requirement | Priority |
|---|---|---|
| FR-A1 | Register with name, email, mobile number (Indian format) and password | M |
| FR-A2 | Log in and log out; sessions expire after inactivity | M |
| FR-A3 | Sample accounts for each role, listed on the login page | M |
| FR-A4 | Profile: display name, short bio, optional photo, gender (optional) and preferences (for example no smoking or music) | S |
| FR-A5 | Simulated "Forgot password" flow that shows the reset link on screen instead of sending an email | C |
| FR-A6 | Others see only the display name, never the email or phone number | M |

### 7.2 Journey publishing (FR-J)
| ID | Requirement | Priority |
|---|---|---|
| FR-J1 | Publish a journey: origin, 0–6 intermediate stops, destination, date, departure time, passenger seats (1–6), vehicle type (car or SUV), estimated total cost and optional notes | M |
| FR-J2 | Choose stops from the place list with type-ahead search; reorder and remove intermediate stops | M |
| FR-J3 | Show the route summary before publishing: stops, distance per segment, total km, suggested cost and cost per km | M |
| FR-J4 | Validate: at least 2 distinct stops, no repeated stops, departure in the future, seats 1–6, cost ≥ 0 and ≤ the configured maximum per km | M |
| FR-J5 | Edit a journey. Only time, notes and seats can change after a request is accepted, and seats cannot go below the number already booked | M |
| FR-J6 | Cancel a journey with a reason; every pending and accepted request is notified and closed | M |
| FR-J7 | Set the journey to automatic or manual acceptance (default manual) | C |
| FR-J8 | Mark a journey as started and then completed (simulated) | S |

### 7.3 Search (FR-S)
| ID | Requirement | Priority |
|---|---|---|
| FR-S1 | Search by pickup, drop-off, date and number of seats | M |
| FR-S2 | Optional filters: time window, maximum contribution, vehicle type and preferences | S |
| FR-S3 | Results show route stops with the passenger's part highlighted, departure time, free seats on that part, estimated contribution and the publisher's display name and rating | M |
| FR-S4 | A clear empty state with suggestions (nearby dates, nearby places) | S |
| FR-S5 | Journey details page: full route, segment map diagram, seats per segment, cost split preview and rules | M |

### 7.4 Route compatibility (FR-R)
| ID | Requirement | Priority |
|---|---|---|
| FR-R1 | Apply every compatibility rule in section 6.2 on the server | M |
| FR-R2 | Support partial routes, from any stop to any later stop | M |
| FR-R3 | Near-stop matching within a configurable radius, which the administrator can turn on or off | S |
| FR-R4 | Rank results as described in section 6.2 | S |
| FR-R5 | Check compatibility again when a request is sent and again when it is accepted | M |

### 7.5 Join requests (FR-Q)
| ID | Requirement | Priority |
|---|---|---|
| FR-Q1 | A passenger sends a request with pickup, drop-off, seats and an optional message (up to 200 characters) | M |
| FR-Q2 | Only one active request per passenger per journey | M |
| FR-Q3 | The publisher sees a request inbox for each journey, showing the passenger's name, rating, segment, seats and contribution | M |
| FR-Q4 | The publisher accepts or rejects a request; a reason is optional on reject | M |
| FR-Q5 | A passenger can withdraw a pending request or cancel an accepted seat before departure | M |
| FR-Q6 | Pending requests expire automatically at departure time, or after a configurable time limit (default 24 h) | S |
| FR-Q7 | When a seat is freed, other passengers' contributions are recalculated within the cap rule | M |

### 7.6 Seat management (FR-T)
| ID | Requirement | Priority |
|---|---|---|
| FR-T1 | Track booked and free seats for each segment | M |
| FR-T2 | Reserve seats atomically on accept; reject the accept if any segment is full | M |
| FR-T3 | Release seats on cancel, withdraw or journey cancellation | M |
| FR-T4 | Show seat availability per segment on the journey page | S |
| FR-T5 | Mark a journey as Full when no segment has a free seat | S |

### 7.7 Cost splitting (FR-C)
| ID | Requirement | Priority |
|---|---|---|
| FR-C1 | Work out segment costs and per-person shares exactly as described in section 6.4 | M |
| FR-C2 | Show the estimated contribution in search results, on the journey page and in the request form | M |
| FR-C3 | Show the full split table to the publisher and to each accepted passenger (others' names hidden from passengers) | M |
| FR-C4 | Fix the final split when the journey is started or completed, and keep a snapshot | M |
| FR-C5 | Simulated contribution status: Pending → Marked paid (by the publisher); labelled "Simulated – no real money" | S |
| FR-C6 | The administrator can change the suggested cost per km and the maximum allowed cost per km | S |

### 7.8 Notifications (FR-N)
| ID | Requirement | Priority |
|---|---|---|
| FR-N1 | In-app notifications for a new request, accepted, rejected, withdrawn, cancelled, journey edited, journey cancelled and contribution changed | M |
| FR-N2 | Unread count in the header; mark as read | S |

### 7.9 Ratings (FR-V)
| ID | Requirement | Priority |
|---|---|---|
| FR-V1 | After a completed journey, publisher and passengers can rate each other 1–5 with an optional comment | C |
| FR-V2 | One rating per pair per journey; an average is shown only after 3 ratings | C |

### 7.10 Administration (FR-D)
| ID | Requirement | Priority |
|---|---|---|
| FR-D1 | Dashboard: user count, open journeys, requests by status, completed journeys and total simulated contributions | M |
| FR-D2 | Lists of users, journeys and requests with search and filters | M |
| FR-D3 | Suspend or reactivate a user; remove a journey with a reason | M |
| FR-D4 | Manage places (name, coordinates) and the distance table | S |
| FR-D5 | Settings: near-stop radius, request time limit, cost per km, maximum cost per km | S |
| FR-D6 | Activity log of administrator actions (who, what, when) | S |
| FR-D7 | Reset the sample data with one action (demo convenience) | S |

## 8. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-1 | Usability | Mobile-first responsive design that works on Android Chrome, iPhone Safari and desktop browsers from 360 px wide |
| NFR-2 | Usability | Publishing a journey takes no more than 3 steps; searching and sending a request takes no more than 3 screens |
| NFR-3 | Accessibility | WCAG 2.1 AA contrast, keyboard access, visible focus, labelled form fields, touch targets ≥ 44 px |
| NFR-4 | Performance | Search returns in under 1 s for up to 1,000 journeys of sample data; pages are interactive in under 3 s on a mid-range phone |
| NFR-5 | Correctness | Every cost and seat calculation happens on the server in integer paise; the browser's values are never trusted |
| NFR-6 | Concurrency | Two publishers' or passengers' simultaneous actions can never overbook a segment (transactions or atomic updates) |
| NFR-7 | Security | Passwords are hashed; authorisation is checked on the server for every action; users read and change only their own data; administrator pages need the administrator role |
| NFR-8 | Privacy | Phone numbers and emails are never shown to other users; only fictional data is used in the demo |
| NFR-9 | Reliability | Clear error messages; failed actions leave data unchanged |
| NFR-10 | Maintainability | Modular code with separate route-matching and cost-splitting modules, each covered by automated unit tests |
| NFR-11 | Localisation | INR (₹) with Indian digit grouping, DD MMM YYYY dates, 12-hour time, Asia/Kolkata timezone |
| NFR-12 | Transparency | Every simulated feature is labelled as simulated or demo in the interface |
| NFR-13 | Portability | Runs locally with one setup command and can be deployed to a free hosting tier |
| NFR-14 | Documentation | README, setup guide, sample accounts, schema description and test report |

## 9. User workflows

### 9.1 Registration and login
1. The visitor opens RideH4 and chooses **Sign up**.
2. They enter name, email, mobile and password. Fields are checked as they type.
3. The account is created and they are logged in and taken to the home page.
4. Alternative: the visitor chooses **Log in**, or picks one of the sample accounts.

### 9.2 Publishing a journey
1. The publisher chooses **Publish a journey**.
2. **Step 1, route:** choose the origin and destination, then add intermediate stops in order.
3. **Step 2, details:** date, departure time, passenger seats, vehicle type and notes.
4. **Step 3, cost and review:** the app shows segment distances and a suggested cost; the publisher accepts or edits it and sees an example split.
5. The publisher chooses **Publish**. The journey becomes **Open** and appears in search.
6. Errors: past date, repeated stop or cost over the maximum each show a message on the field concerned.

### 9.3 Searching and requesting to join
1. The passenger enters pickup, drop-off, date and seats, then chooses **Search**.
2. The system lists compatible journeys, ranked, with the estimated contribution for each.
3. The passenger opens a journey and sees the route with their part highlighted, seats per segment and the split preview.
4. They choose **Request to join** and add an optional message.
5. The system checks compatibility again and creates a **Pending** request; the publisher is notified.
6. Errors: the journey became full or was cancelled, so the request is refused with an explanation.

### 9.4 Publisher handles requests
1. The publisher opens **My journeys → Requests**.
2. For each request they see the passenger, segment, seats and contribution.
3. **Accept:** the system reserves seats on every segment in one operation, recalculates the split and notifies everyone affected.
4. **Reject:** the request is closed and the passenger is notified.
5. Error: accepting fails if a segment filled up in the meantime; the publisher sees why.

### 9.5 Cancellation
1. **Passenger withdraws** a pending request: it is closed and the publisher is notified.
2. **Passenger cancels** an accepted seat before departure: seats are released, the split is recalculated and the publisher is notified.
3. **Publisher cancels the journey:** every request is closed, all passengers are notified and the journey is shown as **Cancelled**.

### 9.6 Trip day and completion (simulated)
1. The publisher marks the journey **Started**, which fixes the final split.
2. The publisher marks it **Completed**.
3. The publisher marks each passenger's contribution **Paid (simulated)**.
4. Both sides may rate each other.

### 9.7 Administrator
1. The administrator logs in and sees the dashboard.
2. They review users, journeys and requests; suspend a user or remove a journey with a reason.
3. They change settings or places; every action is recorded in the activity log.
4. They can reset the sample data before a demonstration.

## 10. Journey and request states

**Journey:** `Draft → Open → Full ⇄ Open → Started → Completed`, and `Open | Full → Cancelled`. A journey in Open or Full moves to Expired when the departure time passes without being started.

**Join request:** `Pending → Accepted | Rejected | Withdrawn | Expired`, and `Accepted → Cancelled` (by the passenger, or because the journey was cancelled). Only the moves listed here are allowed, and the server enforces them.

**Contribution (simulated):** `Estimated → Final → Marked paid`.

## 11. Project limitations

1. **Prototype only.** RideH4 is a demonstration. It must not be used to arrange real trips with strangers.
2. **Fixed place list.** Only places in the sample list can be used; distances come from a fixed table, not live road routing.
3. **Approximate distances.** Sample distances are approximate and for demonstration.
4. **Stops are the only matching points.** A passenger can join or leave only at a stop (or within the near-stop radius), not at an arbitrary point along the road.
5. **No real payments.** Contributions are calculations with a simulated paid status; no money moves.
6. **No identity or vehicle checks.** Users and vehicles are not verified.
7. **No live tracking or communication.** There is no GPS, chat with phone numbers, SMS or email.
8. **Equal split by occupancy.** The cost model ignores extra luggage, detours and the publisher's choice to charge less.
9. **Single region in sample data.** The sample data covers Maharashtra routes only.
10. **Limited scale.** Built and tested for demonstration volumes (hundreds of users, around 1,000 journeys).

## 12. Acceptance criteria

Written as **Given / When / Then**. Every criterion must pass during the final demonstration.

### AC-1 Registration and login
- **AC-1.1** Given a visitor on Sign up, when they submit valid details, then the account is created and they are logged in.
- **AC-1.2** Given an email that is already registered, when they submit, then the form shows "Email already registered" and no account is created.
- **AC-1.3** Given a logged-in user, when they view another user's profile, then no email or phone number is shown.

### AC-2 Publishing a journey
- **AC-2.1** Given a logged-in user, when they publish Pune → Satara → Karad → Sangli for a future date with 3 seats, then the journey appears in **My journeys** as **Open** with 3 segments and a total of 238 km.
- **AC-2.2** Given a route with the same stop twice, when they publish, then it is refused with a clear message.
- **AC-2.3** Given a departure in the past, when they publish, then it is refused.
- **AC-2.4** Given a journey with 2 seats already booked, when the publisher tries to reduce seats to 1, then it is refused.

### AC-3 Search and route compatibility
- **AC-3.1** Given the Pune → Satara → Karad → Sangli journey, when a passenger searches Pune → Satara on that date, then the journey is listed.
- **AC-3.2** Given the same journey, when a passenger searches Satara → Sangli, then it is listed.
- **AC-3.3** Given the same journey, when a passenger searches Sangli → Pune, then it is **not** listed.
- **AC-3.4** Given the same journey, when a passenger searches Pune → Kolhapur, then it is **not** listed.
- **AC-3.5** Given a journey with 3 free seats, when a passenger searches for 4 seats, then it is **not** listed.
- **AC-3.6** Given the publisher is logged in, when they search their own route, then their own journey is not offered for joining.
- **AC-3.7** Given no compatible journeys, when a search runs, then a helpful empty state is shown.

### AC-4 Intermediate destinations
- **AC-4.1** Given a passenger riding Pune → Satara is accepted on a 3-seat journey, then segment 1 shows 2 free seats and segments 2 and 3 show 3 free seats.
- **AC-4.2** Given segment 1 is full but segments 2 and 3 are not, when a passenger searches Satara → Sangli, then the journey is listed.

### AC-5 Join requests
- **AC-5.1** Given a compatible journey, when a passenger sends a request, then it shows as **Pending** to both sides and the publisher receives a notification.
- **AC-5.2** Given a pending request, when the same passenger tries to request again, then it is refused.
- **AC-5.3** Given a pending request, when the passenger withdraws it, then its status becomes **Withdrawn** and the publisher is notified.

### AC-6 Accept and reject
- **AC-6.1** Given a pending request, when the publisher accepts it, then its status is **Accepted**, seats are reserved on every segment in range and the passenger is notified.
- **AC-6.2** Given a pending request, when the publisher rejects it, then its status is **Rejected**, no seats change and the passenger is notified.
- **AC-6.3** Given two pending requests that together need more seats than are free on a segment, when the publisher accepts both at the same moment (tested with two parallel calls), then exactly one succeeds and the other fails with "Not enough seats".
- **AC-6.4** Given a user who is not the publisher, when they call the accept action directly, then the server refuses it.

### AC-7 Seat management
- **AC-7.1** Given an accepted passenger cancels before departure, then their seats are released on every segment in their range.
- **AC-7.2** Given every segment is full, then the journey status shows **Full** and the journey disappears from search; when a seat is freed it shows **Open** again.
- **AC-7.3** Given the publisher cancels the journey, then all pending and accepted requests are closed and every passenger is notified.

### AC-8 Cost splitting
- **AC-8.1** Given the worked example in section 6.4, then A's contribution is ₹1,003.33, B's is ₹373.33 and the publisher's is ₹1,003.34.
- **AC-8.2** For any journey, the publisher's and passengers' shares add up exactly (to the paisa) to the total cost.
- **AC-8.3** Given an accepted passenger's contribution is shown, when another passenger is accepted on overlapping segments, then the first passenger's contribution goes down or stays the same, never up.
- **AC-8.4** Given a request for 2 seats, then the contribution equals two single-seat shares.
- **AC-8.5** Given a cost above the configured maximum per km, when publishing, then it is refused.
- **AC-8.6** Given a journey is marked **Started**, when a later change is attempted, then the final split stays unchanged and is kept as a snapshot.
- **AC-8.7** Every contribution screen carries the "Simulated – no real money" label.

### AC-9 Notifications
- **AC-9.1** Each event listed in FR-N1 creates exactly one notification for each affected user.
- **AC-9.2** Opening the notification list marks the notifications as read and resets the unread count.

### AC-10 Administration
- **AC-10.1** Given a non-administrator, when they open any administrator page or call an administrator action, then access is refused.
- **AC-10.2** Given an administrator suspends a user, then that user cannot log in, and their open journeys are hidden from search.
- **AC-10.3** Every administrator change appears in the activity log with actor, time and action.
- **AC-10.4** Reset sample data restores the documented sample set.

### AC-11 Non-functional checks
- **AC-11.1** All main screens work at 360 px width without sideways scrolling.
- **AC-11.2** Every form can be completed with the keyboard alone, with visible focus.
- **AC-11.3** Automated unit tests cover the route-matching and cost-splitting modules, including every example in section 6, and all pass.
- **AC-11.4** Search over 1,000 sample journeys returns in under 1 second on the demo machine.

## 13. Sample data plan

- **Places (around 20, Maharashtra):** Pune, Lonavala, Mumbai, Satara, Karad, Sangli, Kolhapur, Ahmednagar, Aurangabad (Chhatrapati Sambhajinagar), Nashik, Solapur, Baramati, Shirur, Wai, Mahabaleshwar, Islampur, Miraj, Phaltan, Shirdi, Chakan.
- **Distances:** an approximate road-distance table between neighbouring places, marked "sample values".
- **Users:** about 12 fictional users (e.g. "Aditi S.", "Kunal M."), plus one administrator. Sample login details are listed in the README.
- **Journeys:** about 25, including the Pune → Satara → Karad → Sangli example, Pune → Lonavala → Mumbai, Pune → Ahmednagar → Aurangabad and Pune → Shirur → Ahmednagar, spread over the next 14 days and across every status.
- **Requests:** a mix of pending, accepted, rejected and withdrawn requests, so every screen has data to show.

## 14. Open decisions for approval

These choices are proposed as defaults. Please confirm or change them.

1. **Cost model.** Segment-based equal split by occupancy, publisher included, contributions never rising after acceptance (section 6.4).
2. **Default suggested cost.** ₹10 per km; maximum allowed ₹15 per km.
3. **Matching.** Stop-based, with optional near-stop matching (10 km radius, on by default).
4. **Maximum stops.** 8 per route (origin and destination plus up to 6 intermediate stops).
5. **Request acceptance.** Manual by default; automatic acceptance only as a "could have" feature.
6. **Ratings.** Included as a "could have" feature.
7. **Technology** (to be confirmed in a later part). Proposed: Next.js (React) with a PostgreSQL database (for example Supabase) or SQLite for a local demo.

---
*End of Part 1. No code has been written. Waiting for approval before moving on to Part 2.*
