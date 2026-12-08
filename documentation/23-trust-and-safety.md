# 23. Trust and safety (Part 22)

Added on 8 December 2026 to remove limitations that needed no outside accounts.
Migration: `supabase/migrations/20261208090000_trust_and_safety.sql`. Database tests 134–147.

## Ride OTP (boarding code)
- When a request is accepted, the database creates a random 4-digit code for that passenger (`ride_boarding`).
- The passenger sees it on the journey page ("Ride OTP") while the journey is active, like Uber, Ola and Rapido show a trip PIN.
- The driver sees a "Passengers and ride OTP" card and types each passenger's code when they get in. A correct code marks them **On board** and notifies them; 5 wrong codes lock checking.
- Nobody can read the codes table directly: the passenger gets only their own code through `my_boarding_code`, and the driver only sees who has boarded (`ride_boarding_status`). The code is shown in the app, not sent by SMS.

## Ratings and reviews
- After a journey is **completed**, passengers rate the driver and the driver rates each passenger (1–5 stars, optional review up to 300 characters). Rating again updates it.
- Only people who were on the journey can rate each other; nobody can rate themselves.
- The publisher card shows the average and number of ratings to everyone, and up to 3 recent written reviews to logged-in members.

## Automatic expiry
- Every 15 minutes (pg_cron on Supabase) and whenever the dashboard or a journey page loads, `expire_stale_journeys()`:
  - expires pending requests on journeys that have already left, and notifies the passenger;
  - expires journeys still Published/Full/Confirmed 24 hours after departure, and tells the publisher they can still mark it completed.
- Live location stops when a journey expires.

## Refunds (Razorpay test mode)
- When a passenger who paid cancels their seat, or the publisher or an administrator cancels the journey, the server refunds the payment through Razorpay (test mode) and records it (`record_payment_refunded`, service role only). The passenger gets a "Refund issued" notification.

## Safety card
- From 6 hours before departure until 24 hours after, the driver and confirmed passengers see **Call 112** (India's emergency number) and **Share my trip**, which sends the route, time, driver and a Google Maps link of the current position through the phone's share menu (or WhatsApp on a computer).

## Security headers and search engines
- A Content-Security-Policy is sent in production, allowing only RideH4 itself, Supabase, OpenStreetMap, the Leaflet files on unpkg and Razorpay.
- `robots.txt` and `sitemap.xml` list the public pages for search engines; private pages are excluded.

## Tested on the live site (8 Dec 2026)
| Check | Result |
|---|---|
| Part 22 database tests 134–147 on the live project | 14 / 14 pass |
| Kunal rates Aditi 5 stars with a review on a completed journey | Pass: "Thanks! Your rating was saved." |
| Aditi accepted on a 10:30 pm journey sees her ride OTP | Pass |
| Kunal enters a wrong OTP, then the right one | Pass: "Wrong code", then "On board" |
| Safety card (Call 112, Share my trip) shown near departure | Pass |
| Map, road route and sitemap.xml with the new security policy | Pass |

## Still not included
- SMS/email notifications and ID/licence verification (need paid outside services), real-money payments (need KYC), background GPS when the page is closed.
