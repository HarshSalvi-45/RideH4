-- RideH4 · Fictional PAST journeys, so "Ride history" has something to show.
-- Run in Supabase: SQL Editor → New query → paste → Run (after sample_rides.sql).
-- publish_ride() correctly refuses past dates, so these rows are inserted directly
-- by the database owner here. Safe to run again: does nothing if they already exist.
--
-- To remove them later:
--   delete from public.rides where description like 'Sample past journey%';

do $$
declare
  v_aditi uuid; v_kunal uuid; v_neha uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  r uuid; q uuid;
begin
  if exists (select 1 from public.rides where description like 'Sample past journey%') then
    raise notice 'Sample past journeys already exist. Nothing to do.';
    return;
  end if;
  select id into v_aditi from public.profiles where email = 'aditi@rideh4.example';
  select id into v_kunal from public.profiles where email = 'kunal@rideh4.example';
  select id into v_neha  from public.profiles where email = 'neha@rideh4.example';
  if v_aditi is null or v_kunal is null or v_neha is null then
    raise exception 'Sample accounts not found. Run npm run seed:users first.';
  end if;

  -- 1. Kunal drove Pune → Satara 10 days ago; Aditi travelled with him (₹1,120 trip, ₹560 each)
  insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, vehicle_category,
                            total_seats, available_seats, total_distance_km, estimated_total_cost_paise, status, description)
  values (v_kunal, 'Pune', 'Satara', v_today - 10, '07:30', 'car', 3, 2, 112, 112000, 'completed',
          'Sample past journey. Completed.')
  returning id into r;
  insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status,
                                    estimated_contribution_paise, created_at, responded_at)
  values (r, v_aditi, 0, 1, 1, 'accepted', 56000, now() - interval '12 days', now() - interval '12 days')
  returning id into q;
  insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats,
                                        agreed_contribution_paise, joined_at)
  values (r, v_aditi, q, 0, 1, 1, 56000, now() - interval '12 days');

  -- 2. Aditi drove Pune → Baramati 18 days ago; Neha travelled with her (₹1,000 trip, ₹500 each)
  insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, vehicle_category,
                            total_seats, available_seats, total_distance_km, estimated_total_cost_paise, status, description)
  values (v_aditi, 'Pune', 'Baramati', v_today - 18, '16:00', 'car', 2, 1, 100, 100000, 'completed',
          'Sample past journey. Completed.')
  returning id into r;
  insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status,
                                    estimated_contribution_paise, created_at, responded_at)
  values (r, v_neha, 0, 1, 1, 'accepted', 50000, now() - interval '20 days', now() - interval '20 days')
  returning id into q;
  insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats,
                                        agreed_contribution_paise, joined_at)
  values (r, v_neha, q, 0, 1, 1, 50000, now() - interval '20 days');

  -- 3. Neha's Pune → Lonavala trip 3 days ago was cancelled; Kunal had a seat
  insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, vehicle_category,
                            total_seats, available_seats, total_distance_km, estimated_total_cost_paise, status,
                            cancel_reason, description)
  values (v_neha, 'Pune', 'Lonavala', v_today - 3, '10:00', 'car', 3, 3, 65, 65000, 'cancelled',
          'Change of plans', 'Sample past journey. Cancelled by the publisher.')
  returning id into r;
  insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status,
                                    estimated_contribution_paise, created_at, responded_at)
  values (r, v_kunal, 0, 1, 1, 'cancelled', 32500, now() - interval '5 days', now() - interval '5 days')
  returning id into q;
  insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats,
                                        agreed_contribution_paise, status, joined_at, cancelled_at)
  values (r, v_kunal, q, 0, 1, 1, 32500, 'cancelled', now() - interval '5 days', now() - interval '4 days');

  raise notice 'Created 3 sample past journeys.';
end;
$$;

select r.origin || ' → ' || r.destination as journey, to_char(r.departure_date, 'DD Mon') as date,
       pp.display_name as publisher, r.status::text as status
  from public.rides r join public.public_profiles pp on pp.id = r.publisher_id
 where r.description like 'Sample past journey%'
 order by r.departure_date desc;
