-- Part 21: live location sharing during a journey.
-- The publisher's browser sends its GPS position (only while they choose to share).
-- Only the publisher, confirmed passengers and administrators can read it.
-- Only the latest position is kept; nothing is stored as a history of movements.

-- New notification type
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'request_received', 'request_accepted', 'request_rejected', 'request_withdrawn',
  'participant_cancelled', 'ride_cancelled', 'ride_updated', 'ride_confirmed', 'ride_reopened',
  'ride_completed', 'system', 'live_location'));

create table if not exists public.ride_locations (
  ride_id     uuid primary key references public.rides (id) on delete cascade,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  accuracy_m  real check (accuracy_m is null or accuracy_m >= 0),
  started_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.ride_locations enable row level security;
revoke all on public.ride_locations from anon, authenticated;
grant select (ride_id, lat, lng, accuracy_m, started_at, updated_at) on public.ride_locations to authenticated;

-- May the caller see this journey's live location?
create or replace function public._can_see_ride_location(p_ride uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rides r
    where r.id = p_ride
      and r.status in ('open', 'full', 'confirmed')
      and (
        r.publisher_id = (select auth.uid())
        or public.is_admin()
        or exists (
          select 1 from public.ride_participants p
          where p.ride_id = r.id and p.passenger_id = (select auth.uid()) and p.status = 'confirmed'
        )
      )
  );
$$;
revoke execute on function public._can_see_ride_location(uuid) from public, anon;
grant execute on function public._can_see_ride_location(uuid) to authenticated;

drop policy if exists ride_locations_read on public.ride_locations;
create policy ride_locations_read on public.ride_locations for select to authenticated
  using (public._can_see_ride_location(ride_id));

-- Publisher shares (or updates) the vehicle position.
-- Allowed from 3 hours before departure to 24 hours after, while the journey is active.
create or replace function public.share_ride_location(p_ride uuid, p_lat double precision, p_lng double precision, p_accuracy real)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
  v_dep timestamp;
  v_now timestamp := (now() at time zone 'Asia/Kolkata');
  v_new boolean;
begin
  perform public._require_active_user();
  select * into v_ride from public.rides where id = p_ride;
  if not found or v_ride.publisher_id <> auth.uid() then
    raise exception 'Only the person driving can share this journey''s location.';
  end if;
  if v_ride.status not in ('open', 'full', 'confirmed') then
    raise exception 'Live location is only available for active journeys.';
  end if;
  v_dep := v_ride.departure_date + v_ride.departure_time;
  if v_now < v_dep - interval '3 hours' or v_now > v_dep + interval '24 hours' then
    raise exception 'You can share your location from 3 hours before departure.';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'That location is not valid.';
  end if;

  v_new := not exists (select 1 from public.ride_locations where ride_id = p_ride);
  insert into public.ride_locations (ride_id, lat, lng, accuracy_m, started_at, updated_at)
  values (p_ride, p_lat, p_lng, least(greatest(coalesce(p_accuracy, 0), 0), 100000), now(), now())
  on conflict (ride_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m, updated_at = now();

  if v_new then
    perform public._notify(p.passenger_id, 'live_location', 'Live location shared',
      public._display_name(auth.uid()) || ' is sharing their live location for the journey to ' || v_ride.destination || '.',
      '/rides/' || p_ride, p_ride)
    from public.ride_participants p
    where p.ride_id = p_ride and p.status = 'confirmed';
  end if;
end;
$$;
revoke execute on function public.share_ride_location(uuid, double precision, double precision, real) from public, anon;
grant execute on function public.share_ride_location(uuid, double precision, double precision, real) to authenticated;

-- Publisher stops sharing: the position is deleted.
create or replace function public.stop_ride_location(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._require_active_user();
  if not exists (select 1 from public.rides where id = p_ride and publisher_id = auth.uid()) then
    raise exception 'Only the person driving can stop sharing this journey''s location.';
  end if;
  delete from public.ride_locations where ride_id = p_ride;
end;
$$;
revoke execute on function public.stop_ride_location(uuid) from public, anon;
grant execute on function public.stop_ride_location(uuid) to authenticated;

-- A finished or cancelled journey stops sharing automatically.
create or replace function public._clear_location_when_inactive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('completed', 'cancelled') then
    delete from public.ride_locations where ride_id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public._clear_location_when_inactive() from public, anon, authenticated;

drop trigger if exists rides_clear_location on public.rides;
create trigger rides_clear_location after update of status on public.rides
  for each row execute function public._clear_location_when_inactive();
