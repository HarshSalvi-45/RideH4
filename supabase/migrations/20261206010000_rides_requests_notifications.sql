-- RideH4 · Part 6 · Rides, stops, join requests, participants and notifications
-- Requires the Part 5 migration (profiles, is_admin()) to have been run first.
-- Run once in Supabase: SQL Editor → New query → paste → Run.
--
-- How access works
-- * Everyone (even logged out) can read open and full journeys and their stops: they are public listings.
-- * Requests, participants and notifications are private to the people involved (and admins).
-- * The browser can NOT insert, update or delete any of these tables directly.
--   Every change goes through a database function below. Each function checks who is calling
--   (auth.uid()), what they may do, and the current state, inside one transaction.
-- * Seats and costs are always calculated here in the database, never taken from the browser.
-- * Money is stored in integer paise (₹1 = 100 paise).
--
-- Route positions: 0 = origin, 1..n = intermediate stops (ride_stops.stop_order), n+1 = destination.
-- Segment i is the stretch from position i to position i+1.

-- ============================================================================
-- 1. Types
-- ============================================================================
create type public.ride_status as enum ('open', 'full', 'started', 'completed', 'cancelled', 'expired');
create type public.vehicle_category as enum ('car', 'suv');
create type public.request_status as enum ('pending', 'accepted', 'rejected', 'withdrawn', 'cancelled', 'expired');
create type public.participant_status as enum ('confirmed', 'cancelled');

-- ============================================================================
-- 2. Tables
-- ============================================================================
create table public.rides (
  id                          uuid primary key default gen_random_uuid(),
  publisher_id                uuid not null references public.profiles (id) on delete cascade,
  origin                      text not null check (char_length(origin) between 2 and 80),
  destination                 text not null check (char_length(destination) between 2 and 80),
  departure_date              date not null,
  departure_time              time not null,
  vehicle_category            public.vehicle_category not null default 'car',
  total_seats                 smallint not null check (total_seats between 1 and 6),
  -- Seats free on EVERY stretch of the route (bookable end to end). Maintained by the database.
  available_seats             smallint not null,
  total_distance_km           numeric(6,1) not null check (total_distance_km > 0 and total_distance_km <= 2000),
  estimated_total_cost_paise  integer not null check (estimated_total_cost_paise >= 0),
  status                      public.ride_status not null default 'open',
  description                 text check (description is null or char_length(description) <= 500),
  cancel_reason               text check (cancel_reason is null or char_length(cancel_reason) <= 200),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint rides_origin_differs check (lower(origin) <> lower(destination)),
  constraint rides_available_seats_range check (available_seats between 0 and total_seats),
  -- At most ₹15 per km (1,500 paise)
  constraint rides_cost_per_km_max check (estimated_total_cost_paise <= total_distance_km * 1500)
);

create table public.ride_stops (
  id              uuid primary key default gen_random_uuid(),
  ride_id         uuid not null references public.rides (id) on delete cascade,
  stop_order      smallint not null check (stop_order between 1 and 6),
  place_name      text not null check (char_length(place_name) between 2 and 80),
  km_from_origin  numeric(6,1) not null check (km_from_origin > 0),
  planned_time    time,
  created_at      timestamptz not null default now(),
  constraint ride_stops_order_unique unique (ride_id, stop_order)
);

create table public.join_requests (
  id                            uuid primary key default gen_random_uuid(),
  ride_id                       uuid not null references public.rides (id) on delete cascade,
  passenger_id                  uuid not null references public.profiles (id) on delete cascade,
  pickup_index                  smallint not null check (pickup_index between 0 and 7),
  dropoff_index                 smallint not null check (dropoff_index between 1 and 7),
  seats_requested               smallint not null default 1 check (seats_requested between 1 and 4),
  message                       text check (message is null or char_length(message) <= 200),
  status                        public.request_status not null default 'pending',
  estimated_contribution_paise  integer not null check (estimated_contribution_paise >= 0),
  response_note                 text check (response_note is null or char_length(response_note) <= 200),
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now(),
  responded_at                  timestamptz,
  constraint join_requests_pickup_before_dropoff check (pickup_index < dropoff_index)
);

create table public.ride_participants (
  id                          uuid primary key default gen_random_uuid(),
  ride_id                     uuid not null references public.rides (id) on delete cascade,
  passenger_id                uuid not null references public.profiles (id) on delete cascade,
  join_request_id             uuid not null unique references public.join_requests (id) on delete cascade,
  pickup_index                smallint not null check (pickup_index between 0 and 7),
  dropoff_index               smallint not null check (dropoff_index between 1 and 7),
  seats                       smallint not null check (seats between 1 and 4),
  -- The most this passenger will pay. Shares can only go down as others join.
  agreed_contribution_paise   integer not null check (agreed_contribution_paise >= 0),
  status                      public.participant_status not null default 'confirmed',
  joined_at                   timestamptz not null default now(),
  cancelled_at                timestamptz,
  constraint ride_participants_pickup_before_dropoff check (pickup_index < dropoff_index)
);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null check (type in (
                'request_received', 'request_accepted', 'request_rejected', 'request_withdrawn',
                'participant_cancelled', 'ride_cancelled', 'system')),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null check (char_length(body) <= 500),
  link        text check (link is null or link like '/%'),
  ride_id     uuid references public.rides (id) on delete set null,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);

comment on table public.rides is 'Journeys published by members. Changed only through database functions.';
comment on table public.ride_stops is 'Ordered intermediate stops of a ride (origin and destination are on rides).';
comment on table public.join_requests is 'Requests from passengers to join part of a ride.';
comment on table public.ride_participants is 'Confirmed passengers and the most they agreed to contribute.';
comment on table public.notifications is 'In-app notifications for one user.';

-- ============================================================================
-- 3. Indexes
-- ============================================================================
create index rides_publisher_idx on public.rides (publisher_id, departure_date desc);
create index rides_search_idx on public.rides (status, departure_date, departure_time);
create index rides_origin_idx on public.rides (lower(origin));
create index rides_destination_idx on public.rides (lower(destination));
create unique index ride_stops_place_unique on public.ride_stops (ride_id, lower(place_name));
create index ride_stops_place_idx on public.ride_stops (lower(place_name));
create index join_requests_ride_idx on public.join_requests (ride_id, status);
create index join_requests_passenger_idx on public.join_requests (passenger_id, status, created_at desc);
-- One active request per passenger per ride
create unique index join_requests_one_active on public.join_requests (ride_id, passenger_id)
  where status in ('pending', 'accepted');
create index ride_participants_ride_idx on public.ride_participants (ride_id, status);
create index ride_participants_passenger_idx on public.ride_participants (passenger_id, status);
create unique index ride_participants_one_confirmed on public.ride_participants (ride_id, passenger_id)
  where status = 'confirmed';
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

-- ============================================================================
-- 4. updated_at triggers (set_updated_at() comes from the Part 5 migration)
-- ============================================================================
create trigger rides_set_updated_at before update on public.rides
  for each row execute function public.set_updated_at();
create trigger join_requests_set_updated_at before update on public.join_requests
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. Public display names (safe columns only; email and mobile are never exposed)
-- ============================================================================
create view public.public_profiles
with (security_invoker = false) as
  select
    p.id,
    split_part(trim(p.full_name), ' ', 1)
      || case when position(' ' in trim(p.full_name)) > 0
              then ' ' || upper(left(reverse(split_part(reverse(trim(p.full_name)), ' ', 1)), 1)) || '.'
              else '' end as display_name,
    p.created_at
  from public.profiles p
  where p.status = 'active';

comment on view public.public_profiles is 'Display names such as "Aditi S." for showing publishers and passengers. No contact details.';

-- ============================================================================
-- 6. Internal helpers (not callable from the app)
-- ============================================================================

-- Seats booked and free on each stretch of a ride
create or replace function public.ride_segment_seats(p_ride uuid)
returns table (segment_index int, from_name text, to_name text, km numeric, booked int, free int)
language sql
stable
security definer
set search_path = ''
as $$
  with r as (
    select id, origin, destination, total_distance_km, total_seats from public.rides where id = p_ride
  ),
  pts as (
    select 0 as idx, r.origin as name, 0::numeric as km from r
    union all
    select s.stop_order::int, s.place_name, s.km_from_origin from public.ride_stops s where s.ride_id = p_ride
    union all
    select (select count(*)::int from public.ride_stops s2 where s2.ride_id = p_ride) + 1, r.destination, r.total_distance_km from r
  ),
  segs as (
    select a.idx as seg, a.name as from_name, b.name as to_name, b.km - a.km as km
    from pts a join pts b on b.idx = a.idx + 1
  ),
  booked as (
    select g.seg,
           coalesce((select sum(p.seats) from public.ride_participants p
                     where p.ride_id = p_ride and p.status = 'confirmed'
                       and p.pickup_index <= g.seg and p.dropoff_index > g.seg), 0)::int as booked
    from segs g
  )
  select g.seg, g.from_name, g.to_name, g.km, b.booked, (select total_seats from r) - b.booked
  from segs g join booked b on b.seg = g.seg
  order by g.seg;
$$;

-- Number of route positions minus one = index of the destination
create or replace function public._ride_destination_index(p_ride uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*)::int from public.ride_stops where ride_id = p_ride) + 1;
$$;

-- Name of a route position
create or replace function public._ride_point_name(p_ride uuid, p_index int)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_index = 0 then (select origin from public.rides where id = p_ride)
    when p_index = public._ride_destination_index(p_ride) then (select destination from public.rides where id = p_ride)
    else (select place_name from public.ride_stops where ride_id = p_ride and stop_order = p_index)
  end;
$$;

-- Recalculate available seats and open/full status after seats change
create or replace function public._refresh_ride_availability(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min int;
  v_max int;
begin
  select min(free), max(free) into v_min, v_max from public.ride_segment_seats(p_ride);
  update public.rides r
     set available_seats = greatest(0, least(r.total_seats, coalesce(v_min, r.total_seats))),
         status = case
                    when r.status in ('open', 'full') then
                      case when coalesce(v_max, 1) <= 0 then 'full'::public.ride_status else 'open'::public.ride_status end
                    else r.status
                  end
   where r.id = p_ride;
end;
$$;

-- Create an in-app notification
create or replace function public._notify(
  p_user uuid, p_type text, p_title text, p_body text, p_link text, p_ride uuid
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, link, ride_id)
  values (p_user, p_type, p_title, left(p_body, 500), p_link, p_ride);
$$;

-- The calling user, who must be logged in and active
create or replace function public._require_active_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Please log in to continue.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Display name for messages
create or replace function public._display_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select display_name from public.public_profiles where id = p_user), 'A member');
$$;

-- Format paise as ₹ for notification text, e.g. 100333 → ₹1,003.33
create or replace function public._format_inr(p_paise bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₹' || trim(to_char(p_paise / 100.0, 'FM99,99,99,990.00'));
$$;

-- ============================================================================
-- 7. Cost estimate (segment-based split, requirements section 6.4)
-- ============================================================================
-- Each stretch costs total_cost × stretch_km / total_km (rounded down to the paisa).
-- That is divided equally among everyone in the car on that stretch:
-- the publisher + confirmed passengers' seats + the seats being requested.
-- Leftover paise stay with the publisher.
create or replace function public.estimate_contribution(
  p_ride uuid, p_pickup int, p_dropoff int, p_seats int default 1
)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ride     public.rides;
  v_seg      record;
  v_total    bigint := 0;
  v_seg_cost bigint;
  v_people   int;
begin
  select * into v_ride from public.rides where id = p_ride;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if p_seats is null or p_seats < 1 or p_seats > 4 then
    raise exception 'Choose between 1 and 4 seats.';
  end if;
  if p_pickup is null or p_dropoff is null or p_pickup < 0 or p_dropoff <= p_pickup
     or p_dropoff > public._ride_destination_index(p_ride) then
    raise exception 'Choose a pickup that comes before your drop-off on this route.';
  end if;

  for v_seg in
    select * from public.ride_segment_seats(p_ride)
    where segment_index >= p_pickup and segment_index < p_dropoff
  loop
    v_seg_cost := floor(v_ride.estimated_total_cost_paise * v_seg.km / v_ride.total_distance_km);
    v_people := 1 + v_seg.booked + p_seats;
    v_total := v_total + floor(v_seg_cost::numeric / v_people)::bigint * p_seats;
  end loop;

  return v_total::int;
end;
$$;

-- ============================================================================
-- 8. Actions the app can call (each one checks permissions itself)
-- ============================================================================

-- 8.1 Publish a journey with its stops, in one step
-- p_stops: [{"place_name": "Satara", "km_from_origin": 112, "planned_time": "10:45"}, ...] in route order
create or replace function public.publish_ride(
  p_origin text,
  p_destination text,
  p_departure_date date,
  p_departure_time time,
  p_vehicle_category public.vehicle_category,
  p_total_seats int,
  p_total_distance_km numeric,
  p_estimated_cost_paise int,
  p_description text default null,
  p_stops jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := public._require_active_user();
  v_origin  text := trim(coalesce(p_origin, ''));
  v_dest    text := trim(coalesce(p_destination, ''));
  v_now     timestamp := (now() at time zone 'Asia/Kolkata');
  v_stops   jsonb := coalesce(p_stops, '[]'::jsonb);
  v_count   int;
  v_ride    uuid;
  v_names   text[];
  v_prev_km numeric := 0;
  v_stop    jsonb;
  v_name    text;
  v_km      numeric;
  i         int;
begin
  if char_length(v_origin) < 2 or char_length(v_dest) < 2 then
    raise exception 'Choose a start and a destination.';
  end if;
  if lower(v_origin) = lower(v_dest) then
    raise exception 'The start and destination must be different places.';
  end if;
  if p_departure_date is null or p_departure_time is null
     or (p_departure_date + p_departure_time) <= v_now then
    raise exception 'Choose a departure date and time in the future.';
  end if;
  if p_departure_date > v_now::date + 90 then
    raise exception 'Journeys can be published up to 90 days ahead.';
  end if;
  if p_total_seats is null or p_total_seats < 1 or p_total_seats > 6 then
    raise exception 'Offer between 1 and 6 passenger seats.';
  end if;
  if p_total_distance_km is null or p_total_distance_km <= 0 or p_total_distance_km > 2000 then
    raise exception 'The route distance must be between 1 and 2,000 km.';
  end if;
  if p_estimated_cost_paise is null or p_estimated_cost_paise < 0
     or p_estimated_cost_paise > p_total_distance_km * 1500 then
    raise exception 'The trip cost can be at most ₹15 per km.';
  end if;
  if jsonb_typeof(v_stops) <> 'array' then
    raise exception 'Stops must be a list.';
  end if;
  v_count := jsonb_array_length(v_stops);
  if v_count > 6 then
    raise exception 'Add at most 6 stops between the start and the destination.';
  end if;

  insert into public.rides (
    publisher_id, origin, destination, departure_date, departure_time, vehicle_category,
    total_seats, available_seats, total_distance_km, estimated_total_cost_paise, description
  ) values (
    v_uid, v_origin, v_dest, p_departure_date, p_departure_time, p_vehicle_category,
    p_total_seats, p_total_seats, p_total_distance_km, p_estimated_cost_paise, nullif(trim(p_description), '')
  )
  returning id into v_ride;

  v_names := array[lower(v_origin), lower(v_dest)];
  for i in 0 .. v_count - 1 loop
    v_stop := v_stops -> i;
    v_name := trim(coalesce(v_stop ->> 'place_name', ''));
    v_km := (v_stop ->> 'km_from_origin')::numeric;
    if char_length(v_name) < 2 then
      raise exception 'Every stop needs a place name.';
    end if;
    if lower(v_name) = any (v_names) then
      raise exception 'Each place can appear only once on a route (% is repeated).', v_name;
    end if;
    if v_km is null or v_km <= v_prev_km or v_km >= p_total_distance_km then
      raise exception 'Stops must be in route order, between the start and the destination.';
    end if;
    insert into public.ride_stops (ride_id, stop_order, place_name, km_from_origin, planned_time)
    values (v_ride, i + 1, v_name, v_km, nullif(v_stop ->> 'planned_time', '')::time);
    v_names := v_names || lower(v_name);
    v_prev_km := v_km;
  end loop;

  return v_ride;
end;
$$;

-- 8.2 Ask to join part of a journey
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
  if v_ride.status not in ('open', 'full') then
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

-- 8.3 Publisher accepts or rejects a request (seats reserved atomically on accept)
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

  if v_ride.status not in ('open', 'full') then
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

-- 8.4 Passenger withdraws a pending request
create or replace function public.withdraw_join_request(p_request uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := public._require_active_user();
  v_req  public.join_requests;
  v_ride public.rides;
begin
  select * into v_req from public.join_requests where id = p_request for update;
  if not found or v_req.passenger_id <> v_uid then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'Only a pending request can be withdrawn.';
  end if;
  update public.join_requests set status = 'withdrawn' where id = p_request;
  select * into v_ride from public.rides where id = v_req.ride_id;
  perform public._notify(
    v_ride.publisher_id, 'request_withdrawn', 'Request withdrawn',
    format('%s withdrew their request to join your journey to %s.', public._display_name(v_uid), v_ride.destination),
    '/requests', v_ride.id);
end;
$$;

-- 8.5 Confirmed passenger gives up their seat before departure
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
  if v_ride.status not in ('open', 'full') then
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

-- 8.6 Publisher cancels the journey (everyone involved is notified)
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
  if v_ride.status not in ('open', 'full') then
    raise exception 'Only an upcoming journey can be cancelled.';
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

-- 8.7 Mark own notifications as read (all, or the given ids)
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := public._require_active_user();
  v_count int;
begin
  update public.notifications
     set is_read = true, read_at = now()
   where user_id = v_uid and not is_read and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ============================================================================
-- 9. Privileges: read-only tables for the app; changes only through functions
-- ============================================================================
revoke all on public.rides, public.ride_stops, public.join_requests,
              public.ride_participants, public.notifications from anon, authenticated;
grant select on public.rides, public.ride_stops to anon, authenticated;
grant select on public.join_requests, public.ride_participants, public.notifications to authenticated;
grant all on public.rides, public.ride_stops, public.join_requests,
             public.ride_participants, public.notifications to service_role;

revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to anon, authenticated, service_role;

-- Internal helpers: not callable through the API at all
revoke execute on function public._ride_destination_index(uuid) from public, anon, authenticated;
revoke execute on function public._ride_point_name(uuid, int) from public, anon, authenticated;
revoke execute on function public._refresh_ride_availability(uuid) from public, anon, authenticated;
revoke execute on function public._notify(uuid, text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public._require_active_user() from public, anon, authenticated;
revoke execute on function public._display_name(uuid) from public, anon, authenticated;
revoke execute on function public._format_inr(bigint) from public, anon, authenticated;

-- Read helpers: visitors can see seats and estimates on public journeys
revoke execute on function public.ride_segment_seats(uuid) from public;
grant execute on function public.ride_segment_seats(uuid) to anon, authenticated;
revoke execute on function public.estimate_contribution(uuid, int, int, int) from public;
grant execute on function public.estimate_contribution(uuid, int, int, int) to anon, authenticated;

-- Actions: logged-in users only (each function checks the details itself)
revoke execute on function public.publish_ride(text, text, date, time, public.vehicle_category, int, numeric, int, text, jsonb) from public, anon;
grant execute on function public.publish_ride(text, text, date, time, public.vehicle_category, int, numeric, int, text, jsonb) to authenticated;
revoke execute on function public.request_to_join(uuid, int, int, int, text) from public, anon;
grant execute on function public.request_to_join(uuid, int, int, int, text) to authenticated;
revoke execute on function public.respond_to_join_request(uuid, boolean, text) from public, anon;
grant execute on function public.respond_to_join_request(uuid, boolean, text) to authenticated;
revoke execute on function public.withdraw_join_request(uuid) from public, anon;
grant execute on function public.withdraw_join_request(uuid) to authenticated;
revoke execute on function public.cancel_participation(uuid) from public, anon;
grant execute on function public.cancel_participation(uuid) to authenticated;
revoke execute on function public.cancel_ride(uuid, text) from public, anon;
grant execute on function public.cancel_ride(uuid, text) to authenticated;
revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- ============================================================================
-- 10. Row Level Security
-- ============================================================================
-- Policy helpers. security definer so policies on rides and join_requests
-- can refer to each other without looping.
create or replace function public.is_ride_publisher(p_ride uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.rides where id = p_ride and publisher_id = (select auth.uid()));
$$;

create or replace function public.has_requested_ride(p_ride uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.join_requests where ride_id = p_ride and passenger_id = (select auth.uid()));
$$;

revoke execute on function public.is_ride_publisher(uuid) from public, anon;
grant execute on function public.is_ride_publisher(uuid) to authenticated;
revoke execute on function public.has_requested_ride(uuid) from public, anon;
grant execute on function public.has_requested_ride(uuid) to authenticated;
alter table public.rides enable row level security;
alter table public.ride_stops enable row level security;
alter table public.join_requests enable row level security;
alter table public.ride_participants enable row level security;
alter table public.notifications enable row level security;

-- Rides: public listings, plus your own and the ones you are involved in
create policy "Anyone can read open and full journeys"
  on public.rides for select to anon, authenticated
  using (status in ('open', 'full'));

create policy "Publishers can read their own journeys"
  on public.rides for select to authenticated
  using (publisher_id = (select auth.uid()));

create policy "Passengers can read journeys they requested"
  on public.rides for select to authenticated
  using (public.has_requested_ride(id));

create policy "Admins can read all journeys"
  on public.rides for select to authenticated
  using (public.is_admin());

-- Stops: visible whenever the journey is visible
create policy "Stops follow their journey"
  on public.ride_stops for select to anon, authenticated
  using (exists (select 1 from public.rides r where r.id = ride_stops.ride_id));

-- Join requests: the passenger, the journey's publisher, admins
create policy "Passengers can read their own requests"
  on public.join_requests for select to authenticated
  using (passenger_id = (select auth.uid()));

create policy "Publishers can read requests for their journeys"
  on public.join_requests for select to authenticated
  using (public.is_ride_publisher(ride_id));

create policy "Admins can read all requests"
  on public.join_requests for select to authenticated
  using (public.is_admin());

-- Participants: the passenger, the journey's publisher, admins
create policy "Passengers can read their own participation"
  on public.ride_participants for select to authenticated
  using (passenger_id = (select auth.uid()));

create policy "Publishers can read participants of their journeys"
  on public.ride_participants for select to authenticated
  using (public.is_ride_publisher(ride_id));

create policy "Admins can read all participants"
  on public.ride_participants for select to authenticated
  using (public.is_admin());

-- Notifications: only your own (not even admins read other people's)
create policy "Users can read their own notifications"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

-- No insert, update or delete policies on any of these tables:
-- all changes go through the functions in section 8.
