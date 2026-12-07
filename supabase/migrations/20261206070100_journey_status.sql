-- RideH4 · Part 15 (2 of 2): journey status management.
-- Needs 20261206070000_journey_status_value.sql to have been run first.
--
-- Allowed changes of rides.status (anything else is refused by the trigger rides_status_guard):
--
--   Published (open) ⇄ Full           automatic, from the seats (_refresh_ride_availability)
--   Published / Full → Confirmed      publisher, before departure            confirm_ride()
--   Confirmed → Published / Full      publisher, before departure            reopen_ride()
--   Published / Full / Confirmed → Completed   publisher, after departure   complete_ride()
--   Published / Full / Confirmed → Cancelled   publisher, with a reason     cancel_ride()
--   Completed, Cancelled              final: no further changes
--
-- Rules for passengers and requests:
--   * Only a Published journey takes requests or new passengers (request_to_join,
--     respond_to_join_request). Full and Confirmed journeys refuse them.
--   * Confirming closes the passenger list: pending requests are declined with a note.
--   * Completing: pending requests expire; confirmed passengers stay on the journey (history).
--   * A passenger can give up a seat on a Published, Full or Confirmed journey until departure.
--   * Request statuses (join_requests.status) are a separate type and never change rides.status.
-- Every function checks the caller is the journey's publisher. Passengers and visitors cannot
-- change journey statuses: the table is read-only for them and these functions refuse them.

-- New notification types ---------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'request_received', 'request_accepted', 'request_rejected', 'request_withdrawn',
  'participant_cancelled', 'ride_cancelled', 'ride_updated', 'ride_confirmed', 'ride_reopened',
  'ride_completed', 'system'));

-- 1. Transition guard: the single place that decides which status changes are valid ------------
create or replace function public._guard_ride_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from     text := old.status::text;
  v_to       text := new.status::text;
  v_departed boolean := (new.departure_date + new.departure_time) <= (now() at time zone 'Asia/Kolkata');
  v_label    jsonb := '{"open":"Published","full":"Full","confirmed":"Confirmed","completed":"Completed",
                       "cancelled":"Cancelled","started":"Started","expired":"Expired"}';
begin
  if v_from = v_to then
    return new;
  end if;

  if v_from in ('open', 'full') and v_to in ('open', 'full') then
    return new;                                                     -- automatic, from seats
  elsif v_from in ('open', 'full') and v_to = 'confirmed' then
    if v_departed then
      raise exception 'A journey can be confirmed only before it leaves.' using errcode = '23514';
    end if;
    return new;
  elsif v_from = 'confirmed' and v_to in ('open', 'full') then
    if v_departed then
      raise exception 'A journey can be reopened only before it leaves.' using errcode = '23514';
    end if;
    return new;
  elsif v_from in ('open', 'full', 'confirmed', 'started', 'expired') and v_to = 'completed' then
    if not v_departed then
      raise exception 'A journey can be marked completed only after its departure time.' using errcode = '23514';
    end if;
    return new;
  elsif v_from in ('open', 'full', 'confirmed', 'started', 'expired') and v_to = 'cancelled' then
    return new;
  end if;

  raise exception 'A journey can''t go from % to %.', v_label ->> v_from, v_label ->> v_to using errcode = '23514';
end;
$$;
revoke execute on function public._guard_ride_status() from public, anon, authenticated;

drop trigger if exists rides_status_guard on public.rides;
create trigger rides_status_guard
  before update of status on public.rides
  for each row execute function public._guard_ride_status();

-- Shared check: the caller is the publisher. Returns the locked journey row.
create or replace function public._lock_own_ride(p_ride uuid)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := public._require_active_user();
  v_ride public.rides;
begin
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if v_ride.publisher_id <> v_uid then
    raise exception 'Only the publisher can change the status of this journey.' using errcode = '42501';
  end if;
  return v_ride;
end;
$$;
revoke execute on function public._lock_own_ride(uuid) from public, anon, authenticated;

-- 2. Confirm: close the passenger list ------------------------------------------------------------
create or replace function public.confirm_ride(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides := public._lock_own_ride(p_ride);
  v_req  record;
  v_person uuid;
begin
  if v_ride.status not in ('open', 'full') then
    raise exception 'Only a published or full journey can be confirmed.';
  end if;

  update public.rides set status = 'confirmed' where id = p_ride;   -- the trigger checks the time

  for v_req in
    select id, passenger_id from public.join_requests where ride_id = p_ride and status = 'pending'
  loop
    update public.join_requests
       set status = 'rejected', responded_at = now(),
           response_note = 'The publisher confirmed the journey with the passengers already on it.'
     where id = v_req.id;
    perform public._notify(
      v_req.passenger_id, 'request_rejected', 'Request declined',
      format('The journey from %s to %s was confirmed without more passengers, so your request was declined.',
             v_ride.origin, v_ride.destination),
      '/requests', p_ride);
  end loop;

  for v_person in
    select passenger_id from public.ride_participants where ride_id = p_ride and status = 'confirmed'
  loop
    perform public._notify(
      v_person, 'ride_confirmed', 'Journey confirmed',
      format('The publisher confirmed the journey from %s to %s on %s. Your seat is set.',
             v_ride.origin, v_ride.destination, to_char(v_ride.departure_date, 'FMDD Mon YYYY')),
      '/rides/' || p_ride, p_ride);
  end loop;
end;
$$;
revoke execute on function public.confirm_ride(uuid) from public, anon;
grant execute on function public.confirm_ride(uuid) to authenticated;

-- 3. Reopen: take requests again -------------------------------------------------------------------
create or replace function public.reopen_ride(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides := public._lock_own_ride(p_ride);
begin
  if v_ride.status <> 'confirmed' then
    raise exception 'Only a confirmed journey can be reopened.';
  end if;
  update public.rides set status = 'open' where id = p_ride;        -- the trigger checks the time
  perform public._refresh_ride_availability(p_ride);                -- becomes Full if no seat is free
end;
$$;
revoke execute on function public.reopen_ride(uuid) from public, anon;
grant execute on function public.reopen_ride(uuid) to authenticated;

-- 4. Complete: the journey took place -------------------------------------------------------------
create or replace function public.complete_ride(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride   public.rides := public._lock_own_ride(p_ride);
  v_person uuid;
begin
  if v_ride.status not in ('open', 'full', 'confirmed') then
    raise exception 'Only a published, full or confirmed journey can be marked completed.';
  end if;

  update public.rides set status = 'completed' where id = p_ride;   -- the trigger checks the time

  update public.join_requests set status = 'expired', responded_at = now()
   where ride_id = p_ride and status = 'pending';

  for v_person in
    select passenger_id from public.ride_participants where ride_id = p_ride and status = 'confirmed'
  loop
    perform public._notify(
      v_person, 'ride_completed', 'Journey completed',
      format('The journey from %s to %s on %s is marked completed. You''ll find it in your history.',
             v_ride.origin, v_ride.destination, to_char(v_ride.departure_date, 'FMDD Mon YYYY')),
      '/history', p_ride);
  end loop;
end;
$$;
revoke execute on function public.complete_ride(uuid) from public, anon;
grant execute on function public.complete_ride(uuid) to authenticated;

-- 5. Existing functions updated for the new statuses (bodies otherwise unchanged from Part 6) -----

create or replace function public.request_to_join(
  p_ride uuid, p_pickup int, p_dropoff int, p_seats int default 1, p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := public._require_active_user();
  v_ride     public.rides;
  v_estimate int;
  v_request  uuid;
begin
  -- Lock the ride so seat checks and accepts happen one at a time
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  -- Part 15: only a published journey takes requests
  if v_ride.status = 'full' then
    raise exception 'This journey is full, so it isn''t taking more requests.';
  elsif v_ride.status = 'confirmed' then
    raise exception 'The publisher has confirmed this journey and isn''t taking more requests.';
  elsif v_ride.status <> 'open' then
    raise exception 'This journey is not taking requests.';
  end if;
  if v_ride.publisher_id = v_uid then
    raise exception 'You can''t request a seat on your own journey.';
  end if;
  if (v_ride.departure_date + v_ride.departure_time) <= (now() at time zone 'Asia/Kolkata') then
    raise exception 'This journey has already departed.';
  end if;
  if exists (select 1 from public.join_requests
             where ride_id = p_ride and passenger_id = v_uid and status in ('pending', 'accepted')) then
    raise exception 'You already have a request for this journey.';
  end if;
  if p_message is not null and char_length(p_message) > 200 then
    raise exception 'Keep your message to 200 characters.';
  end if;

  v_estimate := public.estimate_contribution(p_ride, p_pickup, p_dropoff, p_seats);

  if exists (select 1 from public.ride_segment_seats(p_ride)
             where segment_index >= p_pickup and segment_index < p_dropoff and free < p_seats) then
    raise exception 'Not enough free seats on your part of the route.';
  end if;

  insert into public.join_requests (
    ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, message, estimated_contribution_paise
  ) values (
    p_ride, v_uid, p_pickup, p_dropoff, p_seats, nullif(trim(p_message), ''), v_estimate
  )
  returning id into v_request;

  perform public._notify(
    v_ride.publisher_id, 'request_received', 'New request to join',
    format('%s wants %s %s from %s to %s on your journey to %s.',
           public._display_name(v_uid), p_seats, case when p_seats = 1 then 'seat' else 'seats' end,
           public._ride_point_name(p_ride, p_pickup), public._ride_point_name(p_ride, p_dropoff), v_ride.destination),
    '/requests', p_ride);

  return v_request;
end;
$$;

create or replace function public.respond_to_join_request(
  p_request uuid, p_accept boolean, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := public._require_active_user();
  v_req    public.join_requests;
  v_ride   public.rides;
  v_full   record;
  v_agreed int;
begin
  select * into v_req from public.join_requests where id = p_request;
  if not found then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;

  -- Lock the ride first, then re-read the request, so two accepts can never overbook
  select * into v_ride from public.rides where id = v_req.ride_id for update;
  if v_ride.publisher_id <> v_uid then
    raise exception 'Only the publisher of this journey can respond to requests.' using errcode = '42501';
  end if;
  select * into v_req from public.join_requests where id = p_request for update;
  if v_req.status <> 'pending' then
    raise exception 'This request has already been answered or withdrawn.';
  end if;
  if p_note is not null and char_length(p_note) > 200 then
    raise exception 'Keep your note to 200 characters.';
  end if;

  if not coalesce(p_accept, false) then
    update public.join_requests
       set status = 'rejected', responded_at = now(), response_note = nullif(trim(p_note), '')
     where id = p_request;
    perform public._notify(
      v_req.passenger_id, 'request_rejected', 'Request declined',
      format('Your request to join the journey from %s to %s was declined.', v_ride.origin, v_ride.destination),
      '/requests', v_ride.id);
    return;
  end if;

  -- Part 15: passengers can be added only while the journey is published
  if v_ride.status = 'full' then
    raise exception 'This journey is full, so no more passengers can be accepted.';
  elsif v_ride.status <> 'open' then
    raise exception 'This journey is no longer taking passengers.';
  end if;

  select * into v_full from public.ride_segment_seats(v_ride.id)
   where segment_index >= v_req.pickup_index and segment_index < v_req.dropoff_index
     and free < v_req.seats_requested
   order by segment_index limit 1;
  if found then
    raise exception 'Not enough seats on % → %.', v_full.from_name, v_full.to_name;
  end if;

  -- The share at the moment of acceptance becomes the most this passenger will pay
  v_agreed := public.estimate_contribution(v_ride.id, v_req.pickup_index, v_req.dropoff_index, v_req.seats_requested);

  insert into public.ride_participants (
    ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats, agreed_contribution_paise
  ) values (
    v_ride.id, v_req.passenger_id, v_req.id, v_req.pickup_index, v_req.dropoff_index, v_req.seats_requested, v_agreed
  );

  update public.join_requests
     set status = 'accepted', responded_at = now(), estimated_contribution_paise = v_agreed,
         response_note = nullif(trim(p_note), '')
   where id = p_request;

  perform public._refresh_ride_availability(v_ride.id);

  perform public._notify(
    v_req.passenger_id, 'request_accepted', 'Request accepted',
    format('You''re in. %s %s reserved from %s to %s. Your share is at most %s (simulated).',
           v_req.seats_requested, case when v_req.seats_requested = 1 then 'seat' else 'seats' end,
           public._ride_point_name(v_ride.id, v_req.pickup_index), public._ride_point_name(v_ride.id, v_req.dropoff_index),
           public._format_inr(v_agreed)),
    '/requests', v_ride.id);
end;
$$;

create or replace function public.cancel_participation(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := public._require_active_user();
  v_ride public.rides;
  v_part public.ride_participants;
begin
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  select * into v_part from public.ride_participants
   where ride_id = p_ride and passenger_id = v_uid and status = 'confirmed' for update;
  if not found then
    raise exception 'You don''t have a seat on this journey.';
  end if;
  -- Part 15: a passenger may give up a seat on a published, full or confirmed journey before it leaves
  if v_ride.status not in ('open', 'full', 'confirmed')
     or (v_ride.departure_date + v_ride.departure_time) <= (now() at time zone 'Asia/Kolkata') then
    raise exception 'Seats can be cancelled only before the journey starts.';
  end if;

  update public.ride_participants set status = 'cancelled', cancelled_at = now() where id = v_part.id;
  update public.join_requests set status = 'cancelled' where id = v_part.join_request_id;
  perform public._refresh_ride_availability(p_ride);

  perform public._notify(
    v_ride.publisher_id, 'participant_cancelled', 'A passenger cancelled',
    format('%s gave up their seat from %s to %s. The seat is free again.',
           public._display_name(v_uid), public._ride_point_name(p_ride, v_part.pickup_index),
           public._ride_point_name(p_ride, v_part.dropoff_index)),
    '/requests', p_ride);
end;
$$;

create or replace function public.cancel_ride(p_ride uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := public._require_active_user();
  v_ride   public.rides;
  v_reason text := trim(coalesce(p_reason, ''));
  v_person uuid;
begin
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if v_ride.publisher_id <> v_uid then
    raise exception 'Only the publisher can cancel this journey.' using errcode = '42501';
  end if;
  -- Part 15: a published, full or confirmed journey can be cancelled (not a completed one)
  if v_ride.status not in ('open', 'full', 'confirmed') then
    raise exception 'Only a journey that hasn''t been completed or cancelled can be cancelled.';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 200 then
    raise exception 'Give a short reason (3 to 200 characters).';
  end if;

  update public.rides set status = 'cancelled', cancel_reason = v_reason where id = p_ride;

  for v_person in
    select distinct passenger_id from public.join_requests
     where ride_id = p_ride and status in ('pending', 'accepted')
  loop
    perform public._notify(
      v_person, 'ride_cancelled', 'Journey cancelled',
      format('The journey from %s to %s on %s was cancelled by the publisher: %s',
             v_ride.origin, v_ride.destination, to_char(v_ride.departure_date, 'FMDD Mon YYYY'), v_reason),
      '/requests', p_ride);
  end loop;

  update public.join_requests set status = 'cancelled'
   where ride_id = p_ride and status in ('pending', 'accepted');
  update public.ride_participants set status = 'cancelled', cancelled_at = now()
   where ride_id = p_ride and status = 'confirmed';
end;
$$;
