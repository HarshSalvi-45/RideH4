-- RideH4 · Part 9 · Find compatible journeys (partial-route search)
-- Requires the Part 5, 6 and 8 migrations. Run once in the Supabase SQL Editor.
--
-- A journey matches when the passenger's pickup comes BEFORE their drop-off on its route
-- (start, stops, destination), so Pune → Satara also finds Pune → Satara → Karad → Sangli.
-- Place names are compared ignoring capital letters and extra spaces.
-- Only journeys that are open, haven't departed, and have enough free seats on EVERY stretch
-- of the passenger's part are returned. Cancelled, completed, expired and full journeys never appear.
-- Runs with the caller's permissions (security invoker), so Row Level Security still applies.

create or replace function public.search_rides(
  p_from          text default null,
  p_to            text default null,
  p_date          date default null,
  p_seats         int default 1,
  p_vehicle       public.vehicle_category default null,
  p_time_from     time default null,
  p_time_to       time default null,
  p_preferred_time time default null,
  p_limit         int default 50
)
returns table (
  ride_id                       uuid,
  pickup_index                  int,
  dropoff_index                 int,
  free_seats                    int,
  estimated_contribution_paise  int,
  ride_departure_date           date,
  ride_departure_time           time
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_now  timestamp := (now() at time zone 'Asia/Kolkata');
  v_from text := lower(regexp_replace(trim(coalesce(p_from, '')), '\s+', ' ', 'g'));
  v_to   text := lower(regexp_replace(trim(coalesce(p_to, '')), '\s+', ' ', 'g'));
begin
  if p_seats is null or p_seats < 1 or p_seats > 4 then
    raise exception 'Choose between 1 and 4 seats.';
  end if;
  if v_from <> '' and v_from = v_to then
    raise exception 'Pickup and drop-off must be different places.';
  end if;
  if char_length(v_from) > 80 or char_length(v_to) > 80 then
    raise exception 'Place names can be at most 80 characters.';
  end if;
  if p_time_from is not null and p_time_to is not null and p_time_from > p_time_to then
    raise exception 'The earliest departure time must be before the latest.';
  end if;

  return query
  with base as (
    select r.id, r.origin, r.destination, r.departure_date, r.departure_time,
           (select count(*)::int from public.ride_stops s where s.ride_id = r.id) + 1 as dest_idx
      from public.rides r
     where r.status = 'open'
       and (r.departure_date + r.departure_time) > v_now
       and (p_date is null or r.departure_date = p_date)
       and (p_vehicle is null or r.vehicle_category = p_vehicle)
       and (p_time_from is null or r.departure_time >= p_time_from)
       and (p_time_to is null or r.departure_time <= p_time_to)
  ),
  pts as (
    select b.id, 0 as idx, lower(regexp_replace(trim(b.origin), '\s+', ' ', 'g')) as name from base b
    union all
    select s.ride_id, s.stop_order::int, lower(regexp_replace(trim(s.place_name), '\s+', ' ', 'g'))
      from public.ride_stops s join base b on b.id = s.ride_id
    union all
    select b.id, b.dest_idx, lower(regexp_replace(trim(b.destination), '\s+', ' ', 'g')) from base b
  ),
  matched as (
    select b.id, b.departure_date, b.departure_time,
           case when v_from = '' then 0
                else (select min(p.idx) from pts p where p.id = b.id and p.name = v_from) end as pk,
           case when v_to = '' then b.dest_idx
                else (select max(p.idx) from pts p where p.id = b.id and p.name = v_to) end as dk
      from base b
  ),
  ok as (
    select m.id, m.departure_date, m.departure_time, m.pk, m.dk,
           (select min(sg.free) from public.ride_segment_seats(m.id) sg
             where sg.segment_index >= m.pk and sg.segment_index < m.dk)::int as fs
      from matched m
     where m.pk is not null and m.dk is not null and m.pk < m.dk
  )
  select o.id, o.pk, o.dk, o.fs,
         public.estimate_contribution(o.id, o.pk, o.dk, p_seats),
         o.departure_date, o.departure_time
    from ok o
   where o.fs >= p_seats
   order by
     case when p_preferred_time is null then 0
          else abs(extract(epoch from (o.departure_time - p_preferred_time))) end,
     o.departure_date, o.departure_time
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

revoke execute on function public.search_rides(text, text, date, int, public.vehicle_category, time, time, time, int) from public;
grant execute on function public.search_rides(text, text, date, int, public.vehicle_category, time, time, time, int) to anon, authenticated;
