# 22. Maps, live GPS and test payments (Part 21)

Added on 7–8 December 2026, after the Part 20 handover. Live site: https://rideh4.vercel.app

## Hosting
- Code on GitHub (`HarshSalvi-45/RideH4`), deployed by **Vercel** (Hobby plan). Every upload to GitHub rebuilds the site in about 2 minutes.
- `vercel.json` runs the server functions in Mumbai (`bom1`), next to the Supabase database (`ap-south-1`). With the default US region a journey page took about 6 seconds because every database call crossed the world.
- Vercel settings: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (public), and the secrets `RAZORPAY_KEY_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` (server only, entered by the owner).
- Supabase *Authentication → URL Configuration*: Site URL `https://rideh4.vercel.app`; redirect URLs for the live site and `http://localhost:3000`.

## Maps
- **Journey page:** map of the route (Leaflet + OpenStreetMap tiles) with the road route from the public OSRM server; a passenger's part is drawn in blue. Falls back to straight lines if routing is unavailable.
- **Publish page:** a map button beside every place box opens a picker: search (OpenStreetMap Nominatim, India only) or tap the map. Distances fill in from the road route ("road distance"); the publisher can still change them.
- Picked places are saved in `public.places` (name, lat, lng) by `save_place` so maps work for places outside the built-in list. Matching still uses place names.

## Live GPS location
- On an active journey (published, full or confirmed), from 3 hours before departure until 24 hours after, the driver can tap **Share my live location**. The browser sends its position every 10 seconds while the page is open.
- Only the driver, confirmed passengers and administrators can read it (Row Level Security). Only the latest position is stored; it is deleted when the driver stops sharing or the journey is completed or cancelled. Passengers get a "Live location shared" notification.
- Needs HTTPS and the browser's location permission (works on the live site and on localhost).
- It is the device's **real** location. Because the sample accounts' passwords are public, stop sharing (or complete the test journey) after demonstrating it.

## Payments (Razorpay test mode)
- A confirmed passenger sees **Pay ₹… (test mode)** for their agreed share. The server creates a Razorpay order for exactly that amount, Razorpay Checkout opens, and after payment the server checks Razorpay's signature before recording it with the service-role key.
- The driver sees who has paid and gets a "Payment received (test mode)" notification. One paid payment per passenger seat.
- Only `rzp_test_` keys are accepted by the code, so no real money can move. Test methods: Netbanking → any bank → *Success*, or Razorpay's test cards.
- Not included: refunds when a paid passenger cancels, payouts to drivers.

## Tested on the live site (7 Dec 2026)
| Check | Result |
|---|---|
| Journey map with road route and highlighted part | Pass |
| Map picker: search "Panchgani", road distance filled (102 km) | Pass |
| Payment as Aditi, ₹560 via Razorpay test Netbanking | Pass: recorded `pay_…`, Kunal sees "Paid ₹560" |
| Live location (8 Dec): Kunal shares from the laptop browser, Aditi views | Pass: Aditi saw "Live · updated 21 seconds ago" with Kunal's marker; completing the journey deleted the stored position (0 rows) |
