-- RideH4 · Part 19: security hardening found in the audit.
--
-- 1. Some read-only helper functions (security definer) returned seat counts, stop names or a cost
--    estimate for ANY journey id, including cancelled journeys or journeys of suspended members that
--    the caller cannot read through Row Level Security. They now apply the same visibility rule as
--    the rides read policies. Calls made inside other database functions and triggers are unchanged
--    (the check only applies when the session role is anon or authenticated AND the journey is hidden).
-- 2. Trigger and helper functions that should never be called directly can no longer be executed
--    by visitors or members.

-- Can the person making this request see this journey? (mirrors the rides SELECT policies)
create or replace function public._ride_visible_to_caller(p_ride uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select current_setting('role', true) not in ('anon', 'authenticated')       -- service role, owner, internal jobs
      or exists (
           select 1 from public.rides r
            where r.id = p_ride
              and (   (r.status in ('open', 'full') and public._is_active_member(r.publisher_id))
                   or r.publisher_id = (select auth.uid())
                   or public.is_admin()
                   or public.has_requested_ride(r.id)));
$$;
revoke execute on function public._ride_visible_to_caller(uuid) from public;
grant execute on function public._ride_visible_to_caller(uuid) to anon, authenticated;

-- Seats per stretch: nothing for a journey the caller can't see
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
  where public._ride_visible_to_caller(p_ride)
  order by g.seg;
$$;

-- Cost estimate: "Journey not found." for a journey the caller can't see
create or replace function public.estimate_contribution(p_ride uuid, p_pickup int, p_dropoff int, p_seats int default 1)
returns int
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
  if not found or not public._ride_visible_to_caller(p_ride) then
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

-- Seat summary and cost split: same visibility rule (now also hides suspended members' journeys)
create or replace function public.ride_seat_summary(p_ride uuid)
returns table (total_seats int, occupied_seats int, remaining_seats int, most_free_on_a_stretch int, confirmed_passengers int)
language sql
stable
security definer
set search_path = ''
as $$
  select r.total_seats::int,
         coalesce(max(s.booked), 0)::int,
         greatest(0, coalesce(min(s.free), r.total_seats))::int,
         greatest(0, coalesce(max(s.free), r.total_seats))::int,
         (select count(*)::int from public.ride_participants p where p.ride_id = r.id and p.status = 'confirmed')
    from public.rides r
    left join lateral public.ride_segment_seats(r.id) s on true
   where r.id = p_ride
     and public._ride_visible_to_caller(r.id)
   group by r.id, r.total_seats;
$$;

create or replace function public.ride_cost_split(p_ride uuid)
returns table (total_cost_paise int, confirmed_passenger_seats int, confirmed_participants int,
               per_participant_paise int, remainder_paise int, publisher_paise int)
language sql
stable
security definer
set search_path = ''
as $$
  with r as (
    select r.id, r.estimated_total_cost_paise as total,
           1 + coalesce((select sum(p.seats) from public.ride_participants p
                          where p.ride_id = r.id and p.status = 'confirmed'), 0)::int as people
      from public.rides r
     where r.id = p_ride
       and public._ride_visible_to_caller(r.id)
  )
  select total,
         people - 1,
         people,
         case when people > 0 then total / people else null end,                     -- integer division = round down
         case when people > 0 then total - (total / people) * people else null end,
         case when people > 0 then total - (total / people) * (people - 1) else null end
    from r;
$$;

-- 2. Functions that are only for triggers or for use inside other functions
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public._check_reason(text) from public, anon, authenticated;
