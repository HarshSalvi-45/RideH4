-- Part 22: trust and safety improvements.
--   1. Automatic expiry of old requests and journeys (pg_cron, every 15 minutes)
--   2. Ride OTP: a 4-digit boarding code for each confirmed passenger, checked by the driver
--   3. Ratings and reviews after a completed journey
--   4. Refund records for Razorpay test-mode payments
-- Everything goes through security-definer functions; tables are read-only or hidden for clients.

-- New notification types ---------------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'request_received', 'request_accepted', 'request_rejected', 'request_withdrawn',
  'participant_cancelled', 'ride_cancelled', 'ride_updated', 'ride_confirmed', 'ride_reopened',
  'ride_completed', 'system', 'live_location', 'payment_received',
  'request_expired', 'ride_expired', 'boarded', 'rating_received', 'payment_refunded'));

-- 1. AUTOMATIC EXPIRY ----------------------------------------------------------------------------

-- Status rules: allow open/full/confirmed -> expired after departure (rest unchanged from Part 15)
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
  elsif v_from in ('open', 'full', 'confirmed') and v_to = 'expired' then   -- Part 22: automatic expiry
    if not v_departed then
      raise exception 'A journey can expire only after its departure time.' using errcode = '23514';
    end if;
    return new;
  end if;

  raise exception 'A journey can''t go from % to %.', v_label ->> v_from, v_label ->> v_to using errcode = '23514';
end;
$$;

-- A publisher can still mark an expired journey completed if it took place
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
  if v_ride.status not in ('open', 'full', 'confirmed', 'expired') then
    raise exception 'Only a published, full, confirmed or expired journey can be marked completed.';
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

-- Live location also stops when a journey expires
create or replace function public._clear_location_when_inactive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('completed', 'cancelled', 'expired') then
    delete from public.ride_locations where ride_id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public._clear_location_when_inactive() from public, anon, authenticated;

-- Expire pending requests on journeys that have left, and journeys left open 24 hours after departure.
-- Safe to run any number of times. Returns how many rows changed.
create or replace function public.expire_stale_journeys()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now   timestamp := (now() at time zone 'Asia/Kolkata');
  v_count integer := 0;
  r       record;
begin
  for r in
    select jr.id, jr.passenger_id, jr.ride_id, rd.destination
      from public.join_requests jr
      join public.rides rd on rd.id = jr.ride_id
     where jr.status = 'pending' and (rd.departure_date + rd.departure_time) <= v_now
     for update of jr skip locked
  loop
    update public.join_requests set status = 'expired', responded_at = now() where id = r.id;
    perform public._notify(r.passenger_id, 'request_expired', 'Request expired',
      'Your request for the journey to ' || r.destination || ' expired because the journey left before it was answered.',
      '/requests', r.ride_id);
    v_count := v_count + 1;
  end loop;

  for r in
    select id, publisher_id, destination
      from public.rides
     where status in ('open', 'full', 'confirmed')
       and (departure_date + departure_time) + interval '24 hours' <= v_now
     for update skip locked
  loop
    update public.rides set status = 'expired' where id = r.id;
    perform public._notify(r.publisher_id, 'ride_expired', 'Journey expired',
      'Your journey to ' || r.destination || ' was not marked completed within 24 hours, so it has expired. If it took place, you can still mark it completed.',
      '/rides/' || r.id, r.id);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;
revoke execute on function public.expire_stale_journeys() from public, anon;
grant execute on function public.expire_stale_journeys() to authenticated;

-- Run every 15 minutes with pg_cron when it is available (Supabase has it; a plain local
-- PostgreSQL may not, and then the app's own call on page loads still expires rows).
do $do$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('rideh4-expire-stale', '*/15 * * * *', 'select public.expire_stale_journeys()');
exception when others then
  raise notice 'pg_cron not available, skipping the schedule: %', sqlerrm;
end
$do$;

-- 2. RIDE OTP (BOARDING CODE) ------------------------------------------------------------------

create table if not exists public.ride_boarding (
  participant_id   uuid primary key references public.ride_participants (id) on delete cascade,
  code             text not null check (code ~ '^[0-9]{4}$'),
  failed_attempts  smallint not null default 0 check (failed_attempts between 0 and 10),
  boarded_at       timestamptz
);
alter table public.ride_boarding enable row level security;
revoke all on public.ride_boarding from anon, authenticated;   -- no policies: only the functions below read it

create or replace function public._new_boarding_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select lpad((floor(random() * 10000))::int::text, 4, '0');
$$;
revoke execute on function public._new_boarding_code() from public, anon, authenticated;

create or replace function public._create_boarding_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ride_boarding (participant_id, code) values (new.id, public._new_boarding_code())
  on conflict (participant_id) do nothing;
  return new;
end;
$$;
revoke execute on function public._create_boarding_code() from public, anon, authenticated;

drop trigger if exists ride_participants_boarding_code on public.ride_participants;
create trigger ride_participants_boarding_code after insert on public.ride_participants
  for each row execute function public._create_boarding_code();

insert into public.ride_boarding (participant_id, code)
select id, public._new_boarding_code() from public.ride_participants
on conflict (participant_id) do nothing;

-- Passenger: my code for this journey (only while the journey is active)
create or replace function public.my_boarding_code(p_ride uuid)
returns table (code text, boarded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.code, b.boarded_at
    from public.ride_participants p
    join public.ride_boarding b on b.participant_id = p.id
    join public.rides r on r.id = p.ride_id
   where p.ride_id = p_ride and p.passenger_id = (select auth.uid()) and p.status = 'confirmed'
     and r.status in ('open', 'full', 'confirmed');
$$;
revoke execute on function public.my_boarding_code(uuid) from public, anon;
grant execute on function public.my_boarding_code(uuid) to authenticated;

-- Driver (or admin): who has boarded. Never returns the codes.
create or replace function public.ride_boarding_status(p_ride uuid)
returns table (participant_id uuid, boarded_at timestamptz, locked boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_ride_publisher(p_ride) or public.is_admin()) then
    return;
  end if;
  return query
    select p.id, b.boarded_at, b.failed_attempts >= 5
      from public.ride_participants p
      join public.ride_boarding b on b.participant_id = p.id
     where p.ride_id = p_ride and p.status = 'confirmed';
end;
$$;
revoke execute on function public.ride_boarding_status(uuid) from public, anon;
grant execute on function public.ride_boarding_status(uuid) to authenticated;

-- Driver checks the code the passenger tells them. 5 wrong tries lock it.
create or replace function public.verify_boarding_code(p_participant uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := public._require_active_user();
  v_part public.ride_participants;
  v_ride public.rides;
  v_b    public.ride_boarding;
begin
  select * into v_part from public.ride_participants where id = p_participant;
  if not found or v_part.status <> 'confirmed' then
    raise exception 'Passenger not found on this journey.';
  end if;
  select * into v_ride from public.rides where id = v_part.ride_id;
  if v_ride.publisher_id <> v_uid then
    raise exception 'Only the driver can check boarding codes.' using errcode = '42501';
  end if;
  if v_ride.status not in ('open', 'full', 'confirmed') then
    raise exception 'Boarding codes can only be checked on an active journey.';
  end if;
  select * into v_b from public.ride_boarding where participant_id = p_participant for update;
  if not found then
    raise exception 'This passenger has no boarding code.';
  end if;
  if v_b.boarded_at is not null then
    return true;
  end if;
  if v_b.failed_attempts >= 5 then
    raise exception 'Too many wrong codes. Ask the passenger to check their code, or contact support.';
  end if;
  if coalesce(btrim(p_code), '') <> v_b.code then
    update public.ride_boarding set failed_attempts = failed_attempts + 1 where participant_id = p_participant;
    return false;
  end if;
  update public.ride_boarding set boarded_at = now() where participant_id = p_participant;
  perform public._notify(v_part.passenger_id, 'boarded', 'You''re on board',
    'The driver confirmed your ride OTP for the journey to ' || v_ride.destination || '. Have a safe trip!',
    '/rides/' || v_ride.id, v_ride.id);
  return true;
end;
$$;
revoke execute on function public.verify_boarding_code(uuid, text) from public, anon;
grant execute on function public.verify_boarding_code(uuid, text) to authenticated;

-- 3. RATINGS AND REVIEWS ------------------------------------------------------------------------

create table if not exists public.ride_ratings (
  id          uuid primary key default gen_random_uuid(),
  ride_id     uuid not null references public.rides (id) on delete cascade,
  rater_id    uuid not null references public.profiles (id) on delete cascade,
  ratee_id    uuid not null references public.profiles (id) on delete cascade,
  stars       smallint not null check (stars between 1 and 5),
  comment     text check (comment is null or char_length(comment) <= 300),
  created_at  timestamptz not null default now(),
  constraint ride_ratings_once unique (ride_id, rater_id, ratee_id),
  constraint ride_ratings_not_self check (rater_id <> ratee_id)
);
create index if not exists ride_ratings_ratee_idx on public.ride_ratings (ratee_id, created_at desc);

alter table public.ride_ratings enable row level security;
revoke all on public.ride_ratings from anon, authenticated;
grant select on public.ride_ratings to authenticated;
drop policy if exists ride_ratings_read on public.ride_ratings;
create policy ride_ratings_read on public.ride_ratings for select to authenticated using (true);

create or replace function public._was_on_ride(p_ride uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.rides where id = p_ride and publisher_id = p_user)
      or exists (select 1 from public.ride_participants
                 where ride_id = p_ride and passenger_id = p_user and status = 'confirmed');
$$;
revoke execute on function public._was_on_ride(uuid, uuid) from public, anon, authenticated;

-- Rate someone you travelled with on a completed journey (rating again updates it)
create or replace function public.rate_member(p_ride uuid, p_ratee uuid, p_stars int, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := public._require_active_user();
  v_ride public.rides;
  v_new  boolean;
begin
  select * into v_ride from public.rides where id = p_ride;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if v_ride.status <> 'completed' then
    raise exception 'You can rate people only after the journey is marked completed.';
  end if;
  if p_ratee = v_uid then
    raise exception 'You can''t rate yourself.';
  end if;
  if not public._was_on_ride(p_ride, v_uid) or not public._was_on_ride(p_ride, p_ratee) then
    raise exception 'You can rate only people who travelled on this journey with you.';
  end if;
  -- Passengers rate the driver; the driver rates passengers
  if v_ride.publisher_id <> v_uid and v_ride.publisher_id <> p_ratee then
    raise exception 'Passengers rate the driver of the journey.';
  end if;
  if p_stars is null or p_stars not between 1 and 5 then
    raise exception 'Choose 1 to 5 stars.';
  end if;
  if p_comment is not null and char_length(p_comment) > 300 then
    raise exception 'Keep your review to 300 characters.';
  end if;

  v_new := not exists (select 1 from public.ride_ratings where ride_id = p_ride and rater_id = v_uid and ratee_id = p_ratee);
  insert into public.ride_ratings (ride_id, rater_id, ratee_id, stars, comment)
  values (p_ride, v_uid, p_ratee, p_stars, nullif(btrim(p_comment), ''))
  on conflict (ride_id, rater_id, ratee_id)
    do update set stars = excluded.stars, comment = excluded.comment, created_at = now();

  if v_new then
    perform public._notify(p_ratee, 'rating_received', 'New rating',
      public._display_name(v_uid) || ' rated you ' || p_stars || ' out of 5 for the journey to ' || v_ride.destination || '.',
      '/rides/' || p_ride, p_ride);
  end if;
end;
$$;
revoke execute on function public.rate_member(uuid, uuid, int, text) from public, anon;
grant execute on function public.rate_member(uuid, uuid, int, text) to authenticated;

-- Average stars and number of ratings for a member (visible to everyone, like the publisher summary)
create or replace function public.member_rating_summary(p_user uuid)
returns table (average numeric, ratings integer)
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(stars)::numeric, 1), count(*)::int from public.ride_ratings where ratee_id = p_user;
$$;
revoke execute on function public.member_rating_summary(uuid) from public;
grant execute on function public.member_rating_summary(uuid) to anon, authenticated;

-- 4. REFUNDS FOR TEST-MODE PAYMENTS ----------------------------------------------------------------

alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check check (status in ('created', 'paid', 'refunded'));
alter table public.payments drop constraint if exists payments_paid_has_id;
alter table public.payments add constraint payments_paid_has_id
  check ((status in ('paid', 'refunded')) = (payment_id is not null and paid_at is not null));
alter table public.payments add column if not exists refund_id text check (refund_id is null or char_length(refund_id) between 1 and 64);
alter table public.payments add column if not exists refunded_at timestamptz;

-- Server only: record a refund the server created with Razorpay
create or replace function public.record_payment_refunded(p_payment uuid, p_refund text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_ride public.rides;
begin
  select * into v_pay from public.payments where id = p_payment for update;
  if not found or v_pay.status <> 'paid' then
    return;
  end if;
  update public.payments set status = 'refunded', refund_id = p_refund, refunded_at = now() where id = p_payment;
  select * into v_ride from public.rides where id = v_pay.ride_id;
  perform public._notify(v_pay.passenger_id, 'payment_refunded', 'Refund issued (test mode)',
    'Your payment of ' || public._format_inr(v_pay.amount_paise) || ' for the journey to ' || v_ride.destination
      || ' was refunded because the seat was cancelled. Razorpay test mode: no real money.',
    '/rides/' || v_pay.ride_id, v_pay.ride_id);
end;
$$;
revoke execute on function public.record_payment_refunded(uuid, text) from public, anon, authenticated;
grant execute on function public.record_payment_refunded(uuid, text) to service_role;
