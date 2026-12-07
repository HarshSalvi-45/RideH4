-- RideH4 · Part 15 (1 of 2): add the "confirmed" journey status.
-- Run this file on its own first: PostgreSQL only lets a new enum value be used after it is saved.
--
-- Journey statuses (rides.status) and what the app shows:
--   open       → "Published"   taking requests
--   full       → "Full"        every stretch booked (set automatically from the seats)
--   confirmed  → "Confirmed"   the publisher has closed the passenger list; the journey will run
--   completed  → "Completed"   the journey took place (only after its departure time) → history
--   cancelled  → "Cancelled"   called off by the publisher → history
-- "started" and "expired" exist from Part 6 but are no longer set by anything.
-- Request statuses (join_requests.status) are a separate type and are not affected.

alter type public.ride_status add value if not exists 'confirmed' after 'full';
