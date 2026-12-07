-- RideH4 · Part 8 · Publishers can change their own upcoming journeys
-- Requires the Part 5 and Part 6 migrations. Run once in the Supabase SQL Editor.
--
-- What can be changed: date, time, vehicle, seats, trip cost, description.
-- The route (start, stops, destination) cannot be changed; cancel and publish again instead,
-- because passengers have already been accepted for particular stretches.
-- Rules:
-- * Only the publisher, only while the journey is open or full and hasn't departed.
-- * Seats can't go below the seats already booked on any stretch.
-- * Once passengers are accepted, the trip cost can go down but not up
--   (their agreed share is the most they pay).
-- * Pending requests get fresh estimates; passengers are notified when the date or time changes.

-- New notification type
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'request_received', 'request_accepted', 'request_rejected', 'request_withdrawn',
  'participant_cancelled', 'ride_cancelled', 'ride_updated', 'system'));

create or replace function public.update_ride(
  p_ride uuid,
  p_departure_date date,
  p_departure_time time,
  p_vehicle_category public.vehicle_category,
  p_total_seats int,
  p_estimated_cost_paise int,
  p_description text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := public._require_active_user();
  v_ride       public.rides;
  v_now        timestamp := (now() at time zone 'Asia/Kolkata');
  v_max_booked int;
  v_req        record;
  v_person     uuid;
begin
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if v_ride.publisher_id <> v_uid then
    raise exception 'Only the publisher can change this journey.' using errcode = '42501';
  end if;
  if v_ride.status not in ('open', 'full') then
    raise exception 'Only an upcoming journey can be changed.';
  end if;
  if (v_ride.departure_date + v_ride.departure_time) <= v_now then
    raise exception 'This journey has already departed.';
  end if;

  if p_departure_date is null or p_departure_time is null or (p_departure_date + p_departure_time) <= v_now then
    raise exception 'Choose a departure date and time in the future.';
  end if;
  if p_departure_date > v_now::date + 90 then
    raise exception 'Journeys can be published up to 90 days ahead.';
  end if;
  if p_total_seats is null or p_total_seats < 1 or p_total_seats > 6 then
    raise exception 'Offer between 1 and 6 passenger seats.';
  end if;
  select coalesce(max(booked), 0) into v_max_booked from public.ride_segment_seats(p_ride);
  if p_total_seats < v_max_booked then
    raise exception '% seats are already booked on part of the route, so you can''t offer fewer than %.', v_max_booked, v_max_booked;
  end if;
  if p_estimated_cost_paise is null or p_estimated_cost_paise < 0
     or p_estimated_cost_paise > v_ride.total_distance_km * 1500 then
    raise exception 'The trip cost can be at most ₹15 per km.';
  end if;
  if p_estimated_cost_paise > v_ride.estimated_total_cost_paise
     and exists (select 1 from public.ride_participants where ride_id = p_ride and status = 'confirmed') then
    raise exception 'The trip cost can''t go up once passengers have been accepted.';
  end if;
  if p_description is not null and char_length(p_description) > 500 then
    raise exception 'Keep the description to 500 characters.';
  end if;

  update public.rides
     set departure_date = p_departure_date,
         departure_time = p_departure_time,
         vehicle_category = p_vehicle_category,
         total_seats = p_total_seats,
         available_seats = least(available_seats, p_total_seats),
         estimated_total_cost_paise = p_estimated_cost_paise,
         description = nullif(trim(p_description), '')
   where id = p_ride;

  perform public._refresh_ride_availability(p_ride);

  -- Pending requests: show estimates based on the new cost
  for v_req in
    select id, pickup_index, dropoff_index, seats_requested
      from public.join_requests where ride_id = p_ride and status = 'pending'
  loop
    update public.join_requests
       set estimated_contribution_paise =
           public.estimate_contribution(p_ride, v_req.pickup_index, v_req.dropoff_index, v_req.seats_requested)
     where id = v_req.id;
  end loop;

  -- Tell passengers if the date or time moved
  if p_departure_date <> v_ride.departure_date or p_departure_time <> v_ride.departure_time then
    for v_person in
      select distinct passenger_id from public.join_requests
       where ride_id = p_ride and status in ('pending', 'accepted')
    loop
      perform public._notify(
        v_person, 'ride_updated', 'Journey time changed',
        format('The journey from %s to %s now leaves on %s at %s.',
               v_ride.origin, v_ride.destination,
               to_char(p_departure_date, 'FMDD Mon YYYY'), lower(to_char(p_departure_time, 'FMHH12:MI am'))),
        '/rides/' || p_ride, p_ride);
    end loop;
  end if;
end;
$$;

revoke execute on function public.update_ride(uuid, date, time, public.vehicle_category, int, int, text) from public, anon;
grant execute on function public.update_ride(uuid, date, time, public.vehicle_category, int, int, text) to authenticated;
