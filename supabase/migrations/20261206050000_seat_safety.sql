-- RideH4 · Part 13: seat availability and overbooking prevention (safety net)
--
-- Seats were already handled by the Part 6 functions (request_to_join, respond_to_join_request,
-- cancel_participation, cancel_ride) which lock the journey row before checking seats. This
-- migration adds rules at the table level, so they hold for EVERY way of changing seats, including
-- future functions or the dashboard:
--
--  1. ride_participants_capacity_guard: a confirmed passenger can never take a seat that isn't
--     free on every stretch of their part. It locks the journey row first, so two transactions
--     that try to take the last seat are processed one after the other.
--  2. ride_participants_refresh_availability: after any change to confirmed passengers, the
--     journey's available_seats and open/full status are recalculated from the real bookings.
--     Because the value is recalculated (not +1 / -1), it can't drift or be applied twice.
--  3. rides_total_seats_guard: total seats can't be set below the seats already booked.
--  4. ride_seat_summary(): one read function for the seat numbers shown on screen.
--
-- Existing rules that stay in force: check constraint available_seats between 0 and total_seats,
-- unique join_request_id on ride_participants (a request becomes a seat at most once), unique
-- confirmed seat per passenger per journey, pending/rejected requests never count as booked.

-- 1. Capacity guard ------------------------------------------------------------------------------
create or replace function public._guard_ride_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total int;
  v_seg   int;
  v_used  int;
begin
  if new.status <> 'confirmed' then
    return new;
  end if;
  -- Giving seats back or shortening the part can never overbook
  if tg_op = 'UPDATE' and old.status = 'confirmed' and new.seats <= old.seats
     and new.pickup_index >= old.pickup_index and new.dropoff_index <= old.dropoff_index then
    return new;
  end if;

  -- Serialise every seat change on this journey (same lock the Part 6 functions take)
  select total_seats into v_total from public.rides where id = new.ride_id for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;

  select g.i, coalesce(sum(p.seats), 0)::int
    into v_seg, v_used
    from generate_series(new.pickup_index, new.dropoff_index - 1) as g(i)
    left join public.ride_participants p
      on p.ride_id = new.ride_id and p.status = 'confirmed' and p.id <> new.id
     and p.pickup_index <= g.i and p.dropoff_index > g.i
   group by g.i
  having coalesce(sum(p.seats), 0) + new.seats > v_total
   order by g.i
   limit 1;

  if found then
    raise exception 'Overbooking prevented: % of % seats are already taken on stretch %, so % more can''t be added.',
      v_used, v_total, v_seg + 1, new.seats
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public._guard_ride_capacity() from public, anon, authenticated;

drop trigger if exists ride_participants_capacity_guard on public.ride_participants;
create trigger ride_participants_capacity_guard
  before insert or update of status, seats, pickup_index, dropoff_index on public.ride_participants
  for each row execute function public._guard_ride_capacity();

-- 2. Keep available_seats and open/full in step with the real bookings -----------------------------
create or replace function public._after_participant_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._refresh_ride_availability(coalesce(new.ride_id, old.ride_id));
  return null;
end;
$$;
revoke execute on function public._after_participant_change() from public, anon, authenticated;

drop trigger if exists ride_participants_refresh_availability on public.ride_participants;
create trigger ride_participants_refresh_availability
  after insert or update or delete on public.ride_participants
  for each row execute function public._after_participant_change();

-- 3. Total seats can't go below what is booked ------------------------------------------------------
create or replace function public._guard_total_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max int;
begin
  if new.total_seats >= old.total_seats then
    return new;
  end if;
  select coalesce(max(booked), 0) into v_max from public.ride_segment_seats(new.id);
  if new.total_seats < v_max then
    raise exception '% seats are already booked on part of the route, so you can''t offer fewer than %.', v_max, v_max
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public._guard_total_seats() from public, anon, authenticated;

drop trigger if exists rides_total_seats_guard on public.rides;
create trigger rides_total_seats_guard
  before update of total_seats on public.rides
  for each row execute function public._guard_total_seats();

-- 4. Seat summary for the screens --------------------------------------------------------------------
-- total_seats            seats the publisher offers
-- occupied_seats         confirmed seats on the busiest stretch
-- remaining_seats        seats free on every stretch (a passenger could ride the whole route)
-- most_free_on_a_stretch seats free on the emptiest stretch (someone could still join part of it)
-- confirmed_passengers   passengers with a confirmed seat (pending requests are not counted)
create or replace function public.ride_seat_summary(p_ride uuid)
returns table (
  total_seats int,
  occupied_seats int,
  remaining_seats int,
  most_free_on_a_stretch int,
  confirmed_passengers int
)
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
     and (r.status in ('open', 'full') or r.publisher_id = (select auth.uid()) or public.is_admin()
          or exists (select 1 from public.ride_participants p2 where p2.ride_id = r.id and p2.passenger_id = (select auth.uid())))
   group by r.id, r.total_seats;
$$;
revoke execute on function public.ride_seat_summary(uuid) from public;
grant execute on function public.ride_seat_summary(uuid) to anon, authenticated;

-- 5. Bring stored availability in line with bookings for existing journeys --------------------------
do $$
declare v_id uuid;
begin
  for v_id in select id from public.rides where status in ('open', 'full') loop
    perform public._refresh_ride_availability(v_id);
  end loop;
end;
$$;
