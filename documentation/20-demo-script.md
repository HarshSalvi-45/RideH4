# 20 · Final demonstration script

A 10-step live demonstration for the project presentation (about 10 minutes). It uses two sample accounts:
**Kunal Mehta** (publisher) and **Aditi Sharma** (passenger). This exact workflow was rehearsed on the live project on
**7 Dec 2026**; the figures below are the ones it produced.

## Before the presentation (10 minutes)
1. Start the website: double-click `scripts/start-website.bat` (or `npm run dev`) and keep the window open.
   For a faster demo, use `npm run build` and then `npm start` instead.
2. Open <http://localhost:3000> in Chrome and visit Home, Find a ride, Dashboard and a journey page once, so the first
   (slower) page loads happen before the audience is watching.
3. Use **two browser windows**: a normal window for Kunal and an *Incognito/InPrivate* window for Aditi, so you can switch
   between the publisher and the passenger without logging out.
4. **Step 10 needs a journey whose departure time has passed** (RideH4 only lets a journey be marked completed after it has
   departed). In Step 2, set the departure for **today, about 10–15 minutes later** than the time you start, and do Step 10 at the end.

## The 10 steps

| Step | Who | What to do | What the audience should see |
|---|---|---|---|
| 1. Log in | Kunal | Log in → tap **Kunal Mehta** under *Sample accounts* → *Log in*. | Dashboard: "Good afternoon, Kunal". |
| 2. Publish with stops | Kunal | *Publish a ride* → Start **Pune**, *Add a stop* **Satara**, *Add a stop* **Karad**, Destination **Sangli** → *Next* → today, a time 10–15 min ahead, Car, 3 seats → *Next* → keep the suggested **₹2,470** → *Next: Review* → *Publish journey*. | Review page, then "Your journey is live". Route Pune → Satara → Karad → Sangli, **247 km**, 3 of 3 seats free on each of the 3 stretches. Cost sharing: ₹2,470 ÷ 1 participant. |
| 3. Search | Aditi | Log in as **Aditi Sharma** → *Find a ride* → Pickup **Pune**, Drop-off **Satara**, today's date → *Search*. | Results for Pune → Satara. |
| 4. Match | (RideH4) | Point at the result card and open *Why it's a match*. | **Compatible** · "Part of route" · "Your part: Pune → Satara" · **Your estimated share ₹570** (her 114 km of the 247 km route). |
| 5. Join request | Aditi | Open the card → add a message ("I'll wait at Swargate") → *Request to join*. | "Request sent · **Pending**". |
| 6. Accept | Kunal | Bell shows a new notification → *Requests* → *Accept* on Aditi's request. | Request **Accepted**, "Agreed share (most they'll pay): ₹570". |
| 7. Seats update | Kunal | Open the journey (*View journey*). | Seats per stretch: **Pune → Satara 1 occupied / 2 free**; Satara → Karad and Karad → Sangli still 3 free. "1 confirmed passenger". |
| 8. Cost recalculated | Kunal | Scroll to *Cost sharing*. | **₹2,470 ÷ 2 participants = ₹1,235 each** (was ₹2,470 alone). Explain: the equal split shows the whole-trip view; Aditi's own share is distance-based (₹570) because she rides only to Satara. |
| 9. Dashboards | Both | Kunal: *Dashboard*. Aditi: *Dashboard*. | Kunal: journey under *My upcoming journeys*, "You're driving", **1 of 3 seats booked**. Aditi: same journey marked **Passenger**, "Pune → Satara · 1 seat · with Kunal M.", **Your share (max) ₹570**, and a "Request accepted" notification. |
| 10. Complete → history | Kunal, then Aditi | After the departure time: Kunal opens the journey → *Mark as completed*. Then both open *History* → *Completed*. | Status timeline shows **Completed**; Aditi gets a "Journey completed" notification; the journey appears under *History → Completed* for both (rehearsal: Kunal ₹1,235, Aditi ₹570). |

## Optional extras (if time allows)
- **Overbooking protection:** show the *Seats* card and explain that the database locks the journey row, so two simultaneous accepts cannot both take the last seat (tested 60/60).
- **Security:** open `/admin` as Aditi: she is sent back to her dashboard. Log in as the administrator to show the dashboard numbers and the moderation log.
- **Mobile view:** press F12 → device toolbar → choose a phone; show the menu button and the journey page.

## What to say about simulated features
- "Costs are **estimates only**. RideH4 does not collect or transfer money."
- "Distances are approximate sample values; there is **no GPS or live tracking**."
- "Notifications are **in-app only**; no SMS, email or push messages are sent."
- "All users and journeys are fictional. This is a college prototype, **not a real transport service**."

## If something goes wrong
| Problem | Fix |
|---|---|
| Page shows "This site can't be reached" | The website is not running: start `scripts/start-website.bat` again. |
| A page takes 5–15 seconds | Normal on the first visit in development mode; warm up pages before the demo or use `npm run build` + `npm start`. |
| "Mark as completed" is not shown | The departure time has not passed yet. Wait, or use a past journey from the sample history to show the *Completed* filter. |
| Search shows no result | Check the date (use the journey's date) and that the journey is not confirmed, full or cancelled. |
