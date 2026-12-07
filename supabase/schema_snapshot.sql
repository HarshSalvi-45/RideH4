-- RideH4 · database schema snapshot (reference only, generated 2026-12-07 from a fresh database
-- built by applying every file in supabase/migrations in order). To set up a project, run the migrations,
-- not this file. Owner/privilege noise removed.

-- PostgreSQL database dump

\restrict RI75V9K15mHg1ACteyeFUGzWiH2NJ2lBv9XDJaUM7Vht6qiaSqv7NegtOnyLzdc

-- Name: public; Type: SCHEMA; Schema: -; Owner: -

CREATE SCHEMA public;

-- Name: account_role; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.account_role AS ENUM (
    'member',
    'admin'
);

-- Name: account_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.account_status AS ENUM (
    'active',
    'suspended'
);

-- Name: participant_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.participant_status AS ENUM (
    'confirmed',
    'cancelled'
);

-- Name: request_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.request_status AS ENUM (
    'pending',
    'accepted',
    'rejected',
    'withdrawn',
    'cancelled',
    'expired'
);

-- Name: ride_status; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.ride_status AS ENUM (
    'open',
    'full',
    'confirmed',
    'started',
    'completed',
    'cancelled',
    'expired'
);

-- Name: vehicle_category; Type: TYPE; Schema: public; Owner: -

CREATE TYPE public.vehicle_category AS ENUM (
    'car',
    'suv'
);

-- Name: _after_participant_change(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._after_participant_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public._refresh_ride_availability(coalesce(new.ride_id, old.ride_id));
  return null;
end;
$$;

-- Name: _check_reason(text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._check_reason(p_reason text) RETURNS text
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 or char_length(trim(p_reason)) > 200 then
    raise exception 'Give a short reason (3 to 200 characters).';
  end if;
  return trim(p_reason);
end;
$$;

-- Name: _display_name(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._display_name(p_user uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select display_name from public.public_profiles where id = p_user), 'A member');
$$;

-- Name: _format_inr(bigint); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._format_inr(p_paise bigint) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select '₹' || trim(to_char(p_paise / 100.0, 'FM99,99,99,990.00'));
$$;

-- Name: _guard_ride_capacity(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._guard_ride_capacity() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: _guard_ride_status(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._guard_ride_status() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: _guard_total_seats(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._guard_total_seats() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: _is_active_member(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._is_active_member(p_user uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.profiles where id = p_user and status = 'active');
$$;

-- Name: rides; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.rides (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    publisher_id uuid NOT NULL,
    origin text NOT NULL,
    destination text NOT NULL,
    departure_date date NOT NULL,
    departure_time time without time zone NOT NULL,
    vehicle_category public.vehicle_category DEFAULT 'car'::public.vehicle_category NOT NULL,
    total_seats smallint NOT NULL,
    available_seats smallint NOT NULL,
    total_distance_km numeric(6,1) NOT NULL,
    estimated_total_cost_paise integer NOT NULL,
    status public.ride_status DEFAULT 'open'::public.ride_status NOT NULL,
    description text,
    cancel_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT rides_available_seats_range CHECK (((available_seats >= 0) AND (available_seats <= total_seats))),
    CONSTRAINT rides_cancel_reason_check CHECK (((cancel_reason IS NULL) OR (char_length(cancel_reason) <= 200))),
    CONSTRAINT rides_cost_per_km_max CHECK (((estimated_total_cost_paise)::numeric <= (total_distance_km * (1500)::numeric))),
    CONSTRAINT rides_description_check CHECK (((description IS NULL) OR (char_length(description) <= 500))),
    CONSTRAINT rides_destination_check CHECK (((char_length(destination) >= 2) AND (char_length(destination) <= 80))),
    CONSTRAINT rides_estimated_total_cost_paise_check CHECK ((estimated_total_cost_paise >= 0)),
    CONSTRAINT rides_origin_check CHECK (((char_length(origin) >= 2) AND (char_length(origin) <= 80))),
    CONSTRAINT rides_origin_differs CHECK ((lower(origin) <> lower(destination))),
    CONSTRAINT rides_total_distance_km_check CHECK (((total_distance_km > (0)::numeric) AND (total_distance_km <= (2000)::numeric))),
    CONSTRAINT rides_total_seats_check CHECK (((total_seats >= 1) AND (total_seats <= 6)))
);

-- Name: _lock_own_ride(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._lock_own_ride(p_ride uuid) RETURNS public.rides
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: _log_admin_action(text, text, uuid, text, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._log_admin_action(p_action text, p_type text, p_target uuid, p_summary text, p_reason text) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.admin_actions (admin_id, action, target_type, target_id, summary, reason)
  values ((select auth.uid()), p_action, p_type, p_target, p_summary, trim(p_reason));
$$;

-- Name: _notify(uuid, text, text, text, text, uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._notify(p_user uuid, p_type text, p_title text, p_body text, p_link text, p_ride uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.notifications (user_id, type, title, body, link, ride_id)
  values (p_user, p_type, p_title, left(p_body, 500), p_link, p_ride);
$$;

-- Name: _refresh_ride_availability(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._refresh_ride_availability(p_ride uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: _require_active_user(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._require_active_user() RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: _require_admin(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._require_admin() RETURNS uuid
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.is_admin() then
    raise exception 'Administrators only.' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;

-- Name: _ride_destination_index(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._ride_destination_index(p_ride uuid) RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select (select count(*)::int from public.ride_stops where ride_id = p_ride) + 1;
$$;

-- Name: _ride_point_name(uuid, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._ride_point_name(p_ride uuid, p_index integer) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case
    when p_index = 0 then (select origin from public.rides where id = p_ride)
    when p_index = public._ride_destination_index(p_ride) then (select destination from public.rides where id = p_ride)
    else (select place_name from public.ride_stops where ride_id = p_ride and stop_order = p_index)
  end;
$$;

-- Name: _ride_visible_to_caller(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public._ride_visible_to_caller(p_ride uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select current_setting('role', true) not in ('anon', 'authenticated')       -- service role, owner, internal jobs
      or exists (
           select 1 from public.rides r
            where r.id = p_ride
              and (   (r.status in ('open', 'full') and public._is_active_member(r.publisher_id))
                   or r.publisher_id = (select auth.uid())
                   or public.is_admin()
                   or public.has_requested_ride(r.id)));
$$;

-- Name: admin_clear_request_message(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_clear_request_message(p_request uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_admin  uuid := public._require_admin();
  v_reason text := public._check_reason(p_reason);
  v_req    public.join_requests;
begin
  select * into v_req from public.join_requests where id = p_request for update;
  if not found then
    raise exception 'Request not found.' using errcode = 'P0002';
  end if;
  if v_req.message is null and v_req.response_note is null then
    raise exception 'This request has no message or note.';
  end if;
  update public.join_requests
     set message = case when message is null then null else '[Removed by an administrator]' end,
         response_note = case when response_note is null then null else '[Removed by an administrator]' end
   where id = p_request;
  perform public._log_admin_action('request_message_cleared', 'request', p_request,
    format('Cleared the message on %s''s request', public._display_name(v_req.passenger_id)),
    v_reason);
end;
$$;

-- Name: admin_clear_ride_description(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_clear_ride_description(p_ride uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_admin  uuid := public._require_admin();
  v_reason text := public._check_reason(p_reason);
  v_ride   public.rides;
begin
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if v_ride.description is null then
    raise exception 'This journey has no description.';
  end if;
  update public.rides set description = '[Removed by an administrator]' where id = p_ride;
  perform public._notify(
    v_ride.publisher_id, 'system', 'Description removed',
    format('An administrator removed the description of your journey from %s to %s: %s', v_ride.origin, v_ride.destination, v_reason),
    '/rides/' || p_ride, p_ride);
  perform public._log_admin_action('journey_description_cleared', 'journey', p_ride,
    format('Cleared the description of %s → %s by %s', v_ride.origin, v_ride.destination, public._display_name(v_ride.publisher_id)),
    v_reason);
end;
$$;

-- Name: admin_recent_activity(integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_recent_activity(p_limit integer DEFAULT 30) RETURNS TABLE(happened_at timestamp with time zone, kind text, summary text, ride_id uuid)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public._require_admin();
  return query
  select * from (
    select r.created_at, 'journey_published'::text,
           format('%s published %s → %s for %s', public._display_name(r.publisher_id), r.origin, r.destination,
                  to_char(r.departure_date, 'FMDD Mon YYYY')),
           r.id
      from public.rides r
    union all
    select q.created_at, 'request_sent',
           format('%s asked to join %s → %s (%s %s)', public._display_name(q.passenger_id), r.origin, r.destination,
                  q.seats_requested, case when q.seats_requested = 1 then 'seat' else 'seats' end),
           r.id
      from public.join_requests q join public.rides r on r.id = q.ride_id
    union all
    select q.responded_at, 'request_' || q.status::text,
           format('Request by %s on %s → %s was %s', public._display_name(q.passenger_id), r.origin, r.destination, q.status::text),
           r.id
      from public.join_requests q join public.rides r on r.id = q.ride_id
     where q.responded_at is not null
    union all
    select a.created_at, 'admin_' || a.action,
           format('%s: %s (reason: %s)', public._display_name(a.admin_id), a.summary, a.reason),
           case when a.target_type = 'journey' then a.target_id else null end
      from public.admin_actions a
  ) feed
  order by 1 desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
end;
$$;

-- Name: admin_remove_ride(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_remove_ride(p_ride uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_admin  uuid := public._require_admin();
  v_reason text := public._check_reason(p_reason);
  v_ride   public.rides;
  v_person uuid;
begin
  select * into v_ride from public.rides where id = p_ride for update;
  if not found then
    raise exception 'Journey not found.' using errcode = 'P0002';
  end if;
  if v_ride.status not in ('open', 'full', 'confirmed') then
    raise exception 'Only a published, full or confirmed journey can be removed.';
  end if;

  update public.rides
     set status = 'cancelled', cancel_reason = left('Removed by an administrator: ' || v_reason, 200)
   where id = p_ride;                                              -- the status trigger allows this

  for v_person in
    select distinct passenger_id from public.join_requests
     where ride_id = p_ride and status in ('pending', 'accepted')
    union
    select v_ride.publisher_id
  loop
    perform public._notify(
      v_person, 'ride_cancelled', 'Journey removed',
      format('The journey from %s to %s on %s was removed by an administrator: %s',
             v_ride.origin, v_ride.destination, to_char(v_ride.departure_date, 'FMDD Mon YYYY'), v_reason),
      '/rides/' || p_ride, p_ride);
  end loop;

  update public.join_requests set status = 'cancelled' where ride_id = p_ride and status in ('pending', 'accepted');
  update public.ride_participants set status = 'cancelled', cancelled_at = now() where ride_id = p_ride and status = 'confirmed';

  perform public._log_admin_action('journey_removed', 'journey', p_ride,
    format('Removed %s → %s on %s by %s', v_ride.origin, v_ride.destination,
           to_char(v_ride.departure_date, 'FMDD Mon YYYY'), public._display_name(v_ride.publisher_id)),
    v_reason);
end;
$$;

-- Name: admin_set_account_status(uuid, public.account_status); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_set_account_status(target uuid, new_status public.account_status) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.is_admin() then
    raise exception 'Only administrators can change account status' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'Administrators cannot change their own status' using errcode = '42501';
  end if;
  update public.profiles set status = new_status where id = target;
end;
$$;

-- Name: admin_set_user_status(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_set_user_status(p_user uuid, p_suspend boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_admin  uuid := public._require_admin();
  v_reason text := public._check_reason(p_reason);
  v_target public.profiles;
begin
  select * into v_target from public.profiles where id = p_user for update;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if v_target.id = v_admin then
    raise exception 'You can''t change the status of your own account.' using errcode = '42501';
  end if;
  if v_target.role = 'admin' then
    raise exception 'Administrator accounts can''t be suspended from the app.' using errcode = '42501';
  end if;
  if p_suspend and v_target.status = 'suspended' then
    raise exception 'This account is already suspended.';
  elsif not p_suspend and v_target.status = 'active' then
    raise exception 'This account is already active.';
  end if;

  update public.profiles set status = case when p_suspend then 'suspended' else 'active' end::public.account_status
   where id = p_user;

  perform public._log_admin_action(
    case when p_suspend then 'user_suspended' else 'user_reactivated' end, 'user', p_user,
    format('%s %s', case when p_suspend then 'Suspended' else 'Reactivated' end, public._display_name(p_user)),
    v_reason);
end;
$$;

-- Name: admin_stats(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.admin_stats() RETURNS TABLE(total_users integer, active_users integer, suspended_users integer, administrators integer, total_journeys integer, published_journeys integer, full_journeys integer, confirmed_journeys integer, completed_journeys integer, cancelled_journeys integer, pending_requests integer, accepted_requests integer, rejected_requests integer, journeys_last_7_days integer, requests_last_7_days integer, admin_actions_last_7_days integer)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public._require_admin();
  return query
  select
    (select count(*)::int from public.profiles),
    (select count(*)::int from public.profiles where status = 'active'),
    (select count(*)::int from public.profiles where status = 'suspended'),
    (select count(*)::int from public.profiles where role = 'admin'),
    (select count(*)::int from public.rides),
    (select count(*)::int from public.rides where status = 'open'),
    (select count(*)::int from public.rides where status = 'full'),
    (select count(*)::int from public.rides where status = 'confirmed'),
    (select count(*)::int from public.rides where status = 'completed'),
    (select count(*)::int from public.rides where status = 'cancelled'),
    (select count(*)::int from public.join_requests where status = 'pending'),
    (select count(*)::int from public.join_requests where status = 'accepted'),
    (select count(*)::int from public.join_requests where status = 'rejected'),
    (select count(*)::int from public.rides where created_at > now() - interval '7 days'),
    (select count(*)::int from public.join_requests where created_at > now() - interval '7 days'),
    (select count(*)::int from public.admin_actions where created_at > now() - interval '7 days');
end;
$$;

-- Name: cancel_participation(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cancel_participation(p_ride uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: cancel_ride(uuid, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.cancel_ride(p_ride uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: complete_ride(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.complete_ride(p_ride uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: confirm_ride(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.confirm_ride(p_ride uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: estimate_contribution(uuid, integer, integer, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.estimate_contribution(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer DEFAULT 1) RETURNS integer
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.handle_new_user() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  v_name   text;
  v_mobile text;
begin
  -- Name: from sign-up metadata, trimmed and limited; fallback to the email's first part
  v_name := left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80);
  if char_length(v_name) < 2 then
    v_name := left(split_part(new.email, '@', 1), 80);
  end if;
  if char_length(v_name) < 2 then
    v_name := 'RideH4 user';
  end if;

  -- Mobile: keep only a valid 10-digit Indian number, otherwise store nothing
  v_mobile := regexp_replace(coalesce(new.raw_user_meta_data ->> 'mobile', ''), '\D', '', 'g');
  if v_mobile ~ '^91[6-9][0-9]{9}$' then
    v_mobile := substr(v_mobile, 3);
  end if;
  if v_mobile !~ '^[6-9][0-9]{9}$' then
    v_mobile := null;
  end if;

  -- role and status always take their defaults ('member', 'active').
  -- Any "role" value in the sign-up metadata is deliberately ignored.
  insert into public.profiles (id, full_name, email, mobile)
  values (new.id, v_name, new.email, v_mobile);

  return new;
end;
$_$;

-- Name: handle_user_email_change(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.handle_user_email_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

-- Name: has_requested_ride(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.has_requested_ride(p_ride uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.join_requests where ride_id = p_ride and passenger_id = (select auth.uid()));
$$;

-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and status = 'active'
  );
$$;

-- Name: is_ride_publisher(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.is_ride_publisher(p_ride uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from public.rides where id = p_ride and publisher_id = (select auth.uid()));
$$;

-- Name: mark_notifications_read(uuid[]); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.mark_notifications_read(p_ids uuid[] DEFAULT NULL::uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: publish_ride(text, text, date, time without time zone, public.vehicle_category, integer, numeric, integer, text, jsonb); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.publish_ride(p_origin text, p_destination text, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_total_distance_km numeric, p_estimated_cost_paise integer, p_description text DEFAULT NULL::text, p_stops jsonb DEFAULT '[]'::jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: publisher_summary(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.publisher_summary(p_user uuid) RETURNS TABLE(display_name text, member_since timestamp with time zone, journeys_published integer, journeys_completed integer, passengers_carried integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select
    pp.display_name,
    pp.created_at,
    (select count(*)::int from public.rides r
      where r.publisher_id = p_user and r.status <> 'cancelled'),
    (select count(*)::int from public.rides r
      where r.publisher_id = p_user and r.status = 'completed'),
    (select coalesce(sum(rp.seats), 0)::int
       from public.ride_participants rp join public.rides r on r.id = rp.ride_id
      where r.publisher_id = p_user and r.status = 'completed' and rp.status = 'confirmed')
  from public.public_profiles pp
  where pp.id = p_user;
$$;

-- Name: reopen_ride(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.reopen_ride(p_ride uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_ride   public.rides := public._lock_own_ride(p_ride);
  v_person uuid;
begin
  if v_ride.status <> 'confirmed' then
    raise exception 'Only a confirmed journey can be reopened.';
  end if;
  update public.rides set status = 'open' where id = p_ride;        -- the trigger checks the time
  perform public._refresh_ride_availability(p_ride);                -- becomes Full if no seat is free

  -- Part 16: tell confirmed passengers the journey status changed (their seat is unchanged)
  for v_person in
    select passenger_id from public.ride_participants where ride_id = p_ride and status = 'confirmed'
  loop
    perform public._notify(
      v_person, 'ride_reopened', 'Journey reopened',
      format('The publisher reopened the journey from %s to %s on %s to new requests. Your seat is unchanged.',
             v_ride.origin, v_ride.destination, to_char(v_ride.departure_date, 'FMDD Mon YYYY')),
      '/rides/' || p_ride, p_ride);
  end loop;
end;
$$;

-- Name: request_to_join(uuid, integer, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.request_to_join(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer DEFAULT 1, p_message text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: respond_to_join_request(uuid, boolean, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.respond_to_join_request(p_request uuid, p_accept boolean, p_note text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: ride_cost_split(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.ride_cost_split(p_ride uuid) RETURNS TABLE(total_cost_paise integer, confirmed_passenger_seats integer, confirmed_participants integer, per_participant_paise integer, remainder_paise integer, publisher_paise integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: ride_seat_summary(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.ride_seat_summary(p_ride uuid) RETURNS TABLE(total_seats integer, occupied_seats integer, remaining_seats integer, most_free_on_a_stretch integer, confirmed_passengers integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: ride_segment_seats(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.ride_segment_seats(p_ride uuid) RETURNS TABLE(segment_index integer, from_name text, to_name text, km numeric, booked integer, free integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: search_rides(text, text, date, integer, public.vehicle_category, time without time zone, time without time zone, time without time zone, integer); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.search_rides(p_from text DEFAULT NULL::text, p_to text DEFAULT NULL::text, p_date date DEFAULT NULL::date, p_seats integer DEFAULT 1, p_vehicle public.vehicle_category DEFAULT NULL::public.vehicle_category, p_time_from time without time zone DEFAULT NULL::time without time zone, p_time_to time without time zone DEFAULT NULL::time without time zone, p_preferred_time time without time zone DEFAULT NULL::time without time zone, p_limit integer DEFAULT 50) RETURNS TABLE(ride_id uuid, pickup_index integer, dropoff_index integer, free_seats integer, estimated_contribution_paise integer, ride_departure_date date, ride_departure_time time without time zone)
    LANGUAGE plpgsql STABLE
    SET search_path TO ''
    AS $$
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

-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Name: update_ride(uuid, date, time without time zone, public.vehicle_category, integer, integer, text); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.update_ride(p_ride uuid, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_estimated_cost_paise integer, p_description text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: withdraw_join_request(uuid); Type: FUNCTION; Schema: public; Owner: -

CREATE FUNCTION public.withdraw_join_request(p_request uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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

-- Name: admin_actions; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.admin_actions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    admin_id uuid NOT NULL,
    action text NOT NULL,
    target_type text NOT NULL,
    target_id uuid NOT NULL,
    summary text NOT NULL,
    reason text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT admin_actions_action_check CHECK ((action = ANY (ARRAY['user_suspended'::text, 'user_reactivated'::text, 'journey_removed'::text, 'journey_description_cleared'::text, 'request_message_cleared'::text]))),
    CONSTRAINT admin_actions_reason_check CHECK (((char_length(reason) >= 3) AND (char_length(reason) <= 200))),
    CONSTRAINT admin_actions_target_type_check CHECK ((target_type = ANY (ARRAY['user'::text, 'journey'::text, 'request'::text])))
);

-- Name: join_requests; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.join_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    passenger_id uuid NOT NULL,
    pickup_index smallint NOT NULL,
    dropoff_index smallint NOT NULL,
    seats_requested smallint DEFAULT 1 NOT NULL,
    message text,
    status public.request_status DEFAULT 'pending'::public.request_status NOT NULL,
    estimated_contribution_paise integer NOT NULL,
    response_note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone,
    CONSTRAINT join_requests_dropoff_index_check CHECK (((dropoff_index >= 1) AND (dropoff_index <= 7))),
    CONSTRAINT join_requests_estimated_contribution_paise_check CHECK ((estimated_contribution_paise >= 0)),
    CONSTRAINT join_requests_message_check CHECK (((message IS NULL) OR (char_length(message) <= 200))),
    CONSTRAINT join_requests_pickup_before_dropoff CHECK ((pickup_index < dropoff_index)),
    CONSTRAINT join_requests_pickup_index_check CHECK (((pickup_index >= 0) AND (pickup_index <= 7))),
    CONSTRAINT join_requests_response_note_check CHECK (((response_note IS NULL) OR (char_length(response_note) <= 200))),
    CONSTRAINT join_requests_seats_requested_check CHECK (((seats_requested >= 1) AND (seats_requested <= 4)))
);

-- Name: notifications; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    link text,
    ride_id uuid,
    is_read boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    CONSTRAINT notifications_body_check CHECK ((char_length(body) <= 500)),
    CONSTRAINT notifications_link_check CHECK (((link IS NULL) OR (link ~~ '/%'::text))),
    CONSTRAINT notifications_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 120))),
    CONSTRAINT notifications_type_check CHECK ((type = ANY (ARRAY['request_received'::text, 'request_accepted'::text, 'request_rejected'::text, 'request_withdrawn'::text, 'participant_cancelled'::text, 'ride_cancelled'::text, 'ride_updated'::text, 'ride_confirmed'::text, 'ride_reopened'::text, 'ride_completed'::text, 'system'::text])))
);

-- Name: profiles; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.profiles (
    id uuid NOT NULL,
    full_name text NOT NULL,
    email text NOT NULL,
    mobile text,
    role public.account_role DEFAULT 'member'::public.account_role NOT NULL,
    status public.account_status DEFAULT 'active'::public.account_status NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT profiles_full_name_check CHECK (((char_length(full_name) >= 2) AND (char_length(full_name) <= 80))),
    CONSTRAINT profiles_mobile_check CHECK (((mobile IS NULL) OR (mobile ~ '^[6-9][0-9]{9}$'::text)))
);

-- Name: public_profiles; Type: VIEW; Schema: public; Owner: -

CREATE VIEW public.public_profiles WITH (security_invoker='false') AS
 SELECT id,
    (split_part(TRIM(BOTH FROM full_name), ' '::text, 1) ||
        CASE
            WHEN (POSITION((' '::text) IN (TRIM(BOTH FROM full_name))) > 0) THEN ((' '::text || upper("left"(reverse(split_part(reverse(TRIM(BOTH FROM full_name)), ' '::text, 1)), 1))) || '.'::text)
            ELSE ''::text
        END) AS display_name,
    created_at
   FROM public.profiles p
  WHERE (status = 'active'::public.account_status);

-- Name: ride_participants; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ride_participants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    passenger_id uuid NOT NULL,
    join_request_id uuid NOT NULL,
    pickup_index smallint NOT NULL,
    dropoff_index smallint NOT NULL,
    seats smallint NOT NULL,
    agreed_contribution_paise integer NOT NULL,
    status public.participant_status DEFAULT 'confirmed'::public.participant_status NOT NULL,
    joined_at timestamp with time zone DEFAULT now() NOT NULL,
    cancelled_at timestamp with time zone,
    CONSTRAINT ride_participants_agreed_contribution_paise_check CHECK ((agreed_contribution_paise >= 0)),
    CONSTRAINT ride_participants_dropoff_index_check CHECK (((dropoff_index >= 1) AND (dropoff_index <= 7))),
    CONSTRAINT ride_participants_pickup_before_dropoff CHECK ((pickup_index < dropoff_index)),
    CONSTRAINT ride_participants_pickup_index_check CHECK (((pickup_index >= 0) AND (pickup_index <= 7))),
    CONSTRAINT ride_participants_seats_check CHECK (((seats >= 1) AND (seats <= 4)))
);

-- Name: ride_stops; Type: TABLE; Schema: public; Owner: -

CREATE TABLE public.ride_stops (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ride_id uuid NOT NULL,
    stop_order smallint NOT NULL,
    place_name text NOT NULL,
    km_from_origin numeric(6,1) NOT NULL,
    planned_time time without time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ride_stops_km_from_origin_check CHECK ((km_from_origin > (0)::numeric)),
    CONSTRAINT ride_stops_place_name_check CHECK (((char_length(place_name) >= 2) AND (char_length(place_name) <= 80))),
    CONSTRAINT ride_stops_stop_order_check CHECK (((stop_order >= 1) AND (stop_order <= 6)))
);

-- Name: admin_actions admin_actions_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.admin_actions
    ADD CONSTRAINT admin_actions_pkey PRIMARY KEY (id);

-- Name: join_requests join_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_pkey PRIMARY KEY (id);

-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

-- Name: ride_participants ride_participants_join_request_id_key; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_participants
    ADD CONSTRAINT ride_participants_join_request_id_key UNIQUE (join_request_id);

-- Name: ride_participants ride_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_participants
    ADD CONSTRAINT ride_participants_pkey PRIMARY KEY (id);

-- Name: ride_stops ride_stops_order_unique; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_stops
    ADD CONSTRAINT ride_stops_order_unique UNIQUE (ride_id, stop_order);

-- Name: ride_stops ride_stops_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_stops
    ADD CONSTRAINT ride_stops_pkey PRIMARY KEY (id);

-- Name: rides rides_pkey; Type: CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_pkey PRIMARY KEY (id);

-- Name: admin_actions_created_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX admin_actions_created_idx ON public.admin_actions USING btree (created_at DESC);

-- Name: join_requests_one_active; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX join_requests_one_active ON public.join_requests USING btree (ride_id, passenger_id) WHERE (status = ANY (ARRAY['pending'::public.request_status, 'accepted'::public.request_status]));

-- Name: join_requests_passenger_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX join_requests_passenger_idx ON public.join_requests USING btree (passenger_id, status, created_at DESC);

-- Name: join_requests_ride_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX join_requests_ride_idx ON public.join_requests USING btree (ride_id, status);

-- Name: notifications_user_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX notifications_user_idx ON public.notifications USING btree (user_id, is_read, created_at DESC);

-- Name: profiles_email_lower_key; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX profiles_email_lower_key ON public.profiles USING btree (lower(email));

-- Name: ride_participants_one_confirmed; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX ride_participants_one_confirmed ON public.ride_participants USING btree (ride_id, passenger_id) WHERE (status = 'confirmed'::public.participant_status);

-- Name: ride_participants_passenger_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX ride_participants_passenger_idx ON public.ride_participants USING btree (passenger_id, status);

-- Name: ride_participants_ride_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX ride_participants_ride_idx ON public.ride_participants USING btree (ride_id, status);

-- Name: ride_stops_place_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX ride_stops_place_idx ON public.ride_stops USING btree (lower(place_name));

-- Name: ride_stops_place_unique; Type: INDEX; Schema: public; Owner: -

CREATE UNIQUE INDEX ride_stops_place_unique ON public.ride_stops USING btree (ride_id, lower(place_name));

-- Name: rides_destination_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rides_destination_idx ON public.rides USING btree (lower(destination));

-- Name: rides_origin_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rides_origin_idx ON public.rides USING btree (lower(origin));

-- Name: rides_publisher_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rides_publisher_idx ON public.rides USING btree (publisher_id, departure_date DESC);

-- Name: rides_search_idx; Type: INDEX; Schema: public; Owner: -

CREATE INDEX rides_search_idx ON public.rides USING btree (status, departure_date, departure_time);

-- Name: join_requests join_requests_set_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER join_requests_set_updated_at BEFORE UPDATE ON public.join_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: profiles profiles_set_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER profiles_set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: ride_participants ride_participants_capacity_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER ride_participants_capacity_guard BEFORE INSERT OR UPDATE OF status, seats, pickup_index, dropoff_index ON public.ride_participants FOR EACH ROW EXECUTE FUNCTION public._guard_ride_capacity();

-- Name: ride_participants ride_participants_refresh_availability; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER ride_participants_refresh_availability AFTER INSERT OR DELETE OR UPDATE ON public.ride_participants FOR EACH ROW EXECUTE FUNCTION public._after_participant_change();

-- Name: rides rides_set_updated_at; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER rides_set_updated_at BEFORE UPDATE ON public.rides FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Name: rides rides_status_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER rides_status_guard BEFORE UPDATE OF status ON public.rides FOR EACH ROW EXECUTE FUNCTION public._guard_ride_status();

-- Name: rides rides_total_seats_guard; Type: TRIGGER; Schema: public; Owner: -

CREATE TRIGGER rides_total_seats_guard BEFORE UPDATE OF total_seats ON public.rides FOR EACH ROW EXECUTE FUNCTION public._guard_total_seats();

-- Name: admin_actions admin_actions_admin_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.admin_actions
    ADD CONSTRAINT admin_actions_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: join_requests join_requests_passenger_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_passenger_id_fkey FOREIGN KEY (passenger_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: join_requests join_requests_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.join_requests
    ADD CONSTRAINT join_requests_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;

-- Name: notifications notifications_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE SET NULL;

-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Name: ride_participants ride_participants_join_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_participants
    ADD CONSTRAINT ride_participants_join_request_id_fkey FOREIGN KEY (join_request_id) REFERENCES public.join_requests(id) ON DELETE CASCADE;

-- Name: ride_participants ride_participants_passenger_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_participants
    ADD CONSTRAINT ride_participants_passenger_id_fkey FOREIGN KEY (passenger_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: ride_participants ride_participants_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_participants
    ADD CONSTRAINT ride_participants_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;

-- Name: ride_stops ride_stops_ride_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.ride_stops
    ADD CONSTRAINT ride_stops_ride_id_fkey FOREIGN KEY (ride_id) REFERENCES public.rides(id) ON DELETE CASCADE;

-- Name: rides rides_publisher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -

ALTER TABLE ONLY public.rides
    ADD CONSTRAINT rides_publisher_id_fkey FOREIGN KEY (publisher_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- Name: rides Admins can read all journeys; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Admins can read all journeys" ON public.rides FOR SELECT TO authenticated USING (public.is_admin());

-- Name: ride_participants Admins can read all participants; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Admins can read all participants" ON public.ride_participants FOR SELECT TO authenticated USING (public.is_admin());

-- Name: profiles Admins can read all profiles; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Admins can read all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());

-- Name: join_requests Admins can read all requests; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Admins can read all requests" ON public.join_requests FOR SELECT TO authenticated USING (public.is_admin());

-- Name: admin_actions Admins can read the admin log; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Admins can read the admin log" ON public.admin_actions FOR SELECT TO authenticated USING (public.is_admin());

-- Name: rides Anyone can read open and full journeys; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Anyone can read open and full journeys" ON public.rides FOR SELECT TO anon, authenticated USING (((status = ANY (ARRAY['open'::public.ride_status, 'full'::public.ride_status])) AND public._is_active_member(publisher_id)));

-- Name: rides Passengers can read journeys they requested; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Passengers can read journeys they requested" ON public.rides FOR SELECT TO authenticated USING (public.has_requested_ride(id));

-- Name: ride_participants Passengers can read their own participation; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Passengers can read their own participation" ON public.ride_participants FOR SELECT TO authenticated USING ((passenger_id = ( SELECT auth.uid() AS uid)));

-- Name: join_requests Passengers can read their own requests; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Passengers can read their own requests" ON public.join_requests FOR SELECT TO authenticated USING ((passenger_id = ( SELECT auth.uid() AS uid)));

-- Name: ride_participants Publishers can read participants of their journeys; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Publishers can read participants of their journeys" ON public.ride_participants FOR SELECT TO authenticated USING (public.is_ride_publisher(ride_id));

-- Name: join_requests Publishers can read requests for their journeys; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Publishers can read requests for their journeys" ON public.join_requests FOR SELECT TO authenticated USING (public.is_ride_publisher(ride_id));

-- Name: rides Publishers can read their own journeys; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Publishers can read their own journeys" ON public.rides FOR SELECT TO authenticated USING ((publisher_id = ( SELECT auth.uid() AS uid)));

-- Name: ride_stops Stops follow their journey; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Stops follow their journey" ON public.ride_stops FOR SELECT TO anon, authenticated USING ((EXISTS ( SELECT 1
   FROM public.rides r
  WHERE (r.id = ride_stops.ride_id))));

-- Name: notifications Users can read their own notifications; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can read their own notifications" ON public.notifications FOR SELECT TO authenticated USING ((user_id = ( SELECT auth.uid() AS uid)));

-- Name: profiles Users can read their own profile; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can read their own profile" ON public.profiles FOR SELECT TO authenticated USING ((( SELECT auth.uid() AS uid) = id));

-- Name: profiles Users can update their own name and mobile; Type: POLICY; Schema: public; Owner: -

CREATE POLICY "Users can update their own name and mobile" ON public.profiles FOR UPDATE TO authenticated USING ((( SELECT auth.uid() AS uid) = id)) WITH CHECK ((( SELECT auth.uid() AS uid) = id));

-- Name: admin_actions; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;

-- Name: join_requests; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.join_requests ENABLE ROW LEVEL SECURITY;

-- Name: notifications; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Name: ride_participants; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.ride_participants ENABLE ROW LEVEL SECURITY;

-- Name: ride_stops; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.ride_stops ENABLE ROW LEVEL SECURITY;

-- Name: rides; Type: ROW SECURITY; Schema: public; Owner: -

ALTER TABLE public.rides ENABLE ROW LEVEL SECURITY;

-- Name: FUNCTION _after_participant_change(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._after_participant_change() FROM PUBLIC;

-- Name: FUNCTION _check_reason(p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._check_reason(p_reason text) FROM PUBLIC;

-- Name: FUNCTION _display_name(p_user uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._display_name(p_user uuid) FROM PUBLIC;

-- Name: FUNCTION _format_inr(p_paise bigint); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._format_inr(p_paise bigint) FROM PUBLIC;

-- Name: FUNCTION _guard_ride_capacity(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._guard_ride_capacity() FROM PUBLIC;

-- Name: FUNCTION _guard_ride_status(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._guard_ride_status() FROM PUBLIC;

-- Name: FUNCTION _guard_total_seats(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._guard_total_seats() FROM PUBLIC;

-- Name: FUNCTION _is_active_member(p_user uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._is_active_member(p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public._is_active_member(p_user uuid) TO anon;
GRANT ALL ON FUNCTION public._is_active_member(p_user uuid) TO authenticated;

-- Name: TABLE rides; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.rides TO anon;
GRANT SELECT ON TABLE public.rides TO authenticated;
GRANT ALL ON TABLE public.rides TO service_role;

-- Name: FUNCTION _lock_own_ride(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._lock_own_ride(p_ride uuid) FROM PUBLIC;

-- Name: FUNCTION _log_admin_action(p_action text, p_type text, p_target uuid, p_summary text, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._log_admin_action(p_action text, p_type text, p_target uuid, p_summary text, p_reason text) FROM PUBLIC;

-- Name: FUNCTION _notify(p_user uuid, p_type text, p_title text, p_body text, p_link text, p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._notify(p_user uuid, p_type text, p_title text, p_body text, p_link text, p_ride uuid) FROM PUBLIC;

-- Name: FUNCTION _refresh_ride_availability(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._refresh_ride_availability(p_ride uuid) FROM PUBLIC;

-- Name: FUNCTION _require_active_user(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._require_active_user() FROM PUBLIC;

-- Name: FUNCTION _require_admin(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._require_admin() FROM PUBLIC;

-- Name: FUNCTION _ride_destination_index(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._ride_destination_index(p_ride uuid) FROM PUBLIC;

-- Name: FUNCTION _ride_point_name(p_ride uuid, p_index integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._ride_point_name(p_ride uuid, p_index integer) FROM PUBLIC;

-- Name: FUNCTION _ride_visible_to_caller(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public._ride_visible_to_caller(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public._ride_visible_to_caller(p_ride uuid) TO anon;
GRANT ALL ON FUNCTION public._ride_visible_to_caller(p_ride uuid) TO authenticated;

-- Name: FUNCTION admin_clear_request_message(p_request uuid, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_clear_request_message(p_request uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_clear_request_message(p_request uuid, p_reason text) TO authenticated;

-- Name: FUNCTION admin_clear_ride_description(p_ride uuid, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_clear_ride_description(p_ride uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_clear_ride_description(p_ride uuid, p_reason text) TO authenticated;

-- Name: FUNCTION admin_recent_activity(p_limit integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_recent_activity(p_limit integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_recent_activity(p_limit integer) TO authenticated;

-- Name: FUNCTION admin_remove_ride(p_ride uuid, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_remove_ride(p_ride uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_remove_ride(p_ride uuid, p_reason text) TO authenticated;

-- Name: FUNCTION admin_set_account_status(target uuid, new_status public.account_status); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_set_account_status(target uuid, new_status public.account_status) FROM PUBLIC;

-- Name: FUNCTION admin_set_user_status(p_user uuid, p_suspend boolean, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_set_user_status(p_user uuid, p_suspend boolean, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_set_user_status(p_user uuid, p_suspend boolean, p_reason text) TO authenticated;

-- Name: FUNCTION admin_stats(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.admin_stats() FROM PUBLIC;
GRANT ALL ON FUNCTION public.admin_stats() TO authenticated;

-- Name: FUNCTION cancel_participation(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cancel_participation(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_participation(p_ride uuid) TO authenticated;

-- Name: FUNCTION cancel_ride(p_ride uuid, p_reason text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.cancel_ride(p_ride uuid, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.cancel_ride(p_ride uuid, p_reason text) TO authenticated;

-- Name: FUNCTION complete_ride(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.complete_ride(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.complete_ride(p_ride uuid) TO authenticated;

-- Name: FUNCTION confirm_ride(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.confirm_ride(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.confirm_ride(p_ride uuid) TO authenticated;

-- Name: FUNCTION estimate_contribution(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.estimate_contribution(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.estimate_contribution(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer) TO anon;
GRANT ALL ON FUNCTION public.estimate_contribution(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer) TO authenticated;

-- Name: FUNCTION handle_new_user(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

-- Name: FUNCTION handle_user_email_change(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.handle_user_email_change() FROM PUBLIC;

-- Name: FUNCTION has_requested_ride(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.has_requested_ride(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.has_requested_ride(p_ride uuid) TO authenticated;

-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;

-- Name: FUNCTION is_ride_publisher(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.is_ride_publisher(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_ride_publisher(p_ride uuid) TO authenticated;

-- Name: FUNCTION mark_notifications_read(p_ids uuid[]); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.mark_notifications_read(p_ids uuid[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.mark_notifications_read(p_ids uuid[]) TO authenticated;

-- Name: FUNCTION publish_ride(p_origin text, p_destination text, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_total_distance_km numeric, p_estimated_cost_paise integer, p_description text, p_stops jsonb); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.publish_ride(p_origin text, p_destination text, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_total_distance_km numeric, p_estimated_cost_paise integer, p_description text, p_stops jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.publish_ride(p_origin text, p_destination text, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_total_distance_km numeric, p_estimated_cost_paise integer, p_description text, p_stops jsonb) TO authenticated;

-- Name: FUNCTION publisher_summary(p_user uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.publisher_summary(p_user uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.publisher_summary(p_user uuid) TO anon;
GRANT ALL ON FUNCTION public.publisher_summary(p_user uuid) TO authenticated;

-- Name: FUNCTION reopen_ride(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.reopen_ride(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reopen_ride(p_ride uuid) TO authenticated;

-- Name: FUNCTION request_to_join(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer, p_message text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.request_to_join(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer, p_message text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.request_to_join(p_ride uuid, p_pickup integer, p_dropoff integer, p_seats integer, p_message text) TO authenticated;

-- Name: FUNCTION respond_to_join_request(p_request uuid, p_accept boolean, p_note text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.respond_to_join_request(p_request uuid, p_accept boolean, p_note text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.respond_to_join_request(p_request uuid, p_accept boolean, p_note text) TO authenticated;

-- Name: FUNCTION ride_cost_split(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.ride_cost_split(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ride_cost_split(p_ride uuid) TO anon;
GRANT ALL ON FUNCTION public.ride_cost_split(p_ride uuid) TO authenticated;

-- Name: FUNCTION ride_seat_summary(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.ride_seat_summary(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ride_seat_summary(p_ride uuid) TO anon;
GRANT ALL ON FUNCTION public.ride_seat_summary(p_ride uuid) TO authenticated;

-- Name: FUNCTION ride_segment_seats(p_ride uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.ride_segment_seats(p_ride uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ride_segment_seats(p_ride uuid) TO anon;
GRANT ALL ON FUNCTION public.ride_segment_seats(p_ride uuid) TO authenticated;

-- Name: FUNCTION search_rides(p_from text, p_to text, p_date date, p_seats integer, p_vehicle public.vehicle_category, p_time_from time without time zone, p_time_to time without time zone, p_preferred_time time without time zone, p_limit integer); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.search_rides(p_from text, p_to text, p_date date, p_seats integer, p_vehicle public.vehicle_category, p_time_from time without time zone, p_time_to time without time zone, p_preferred_time time without time zone, p_limit integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.search_rides(p_from text, p_to text, p_date date, p_seats integer, p_vehicle public.vehicle_category, p_time_from time without time zone, p_time_to time without time zone, p_preferred_time time without time zone, p_limit integer) TO anon;
GRANT ALL ON FUNCTION public.search_rides(p_from text, p_to text, p_date date, p_seats integer, p_vehicle public.vehicle_category, p_time_from time without time zone, p_time_to time without time zone, p_preferred_time time without time zone, p_limit integer) TO authenticated;

-- Name: FUNCTION set_updated_at(); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;

-- Name: FUNCTION update_ride(p_ride uuid, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_estimated_cost_paise integer, p_description text); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.update_ride(p_ride uuid, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_estimated_cost_paise integer, p_description text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.update_ride(p_ride uuid, p_departure_date date, p_departure_time time without time zone, p_vehicle_category public.vehicle_category, p_total_seats integer, p_estimated_cost_paise integer, p_description text) TO authenticated;

-- Name: FUNCTION withdraw_join_request(p_request uuid); Type: ACL; Schema: public; Owner: -

REVOKE ALL ON FUNCTION public.withdraw_join_request(p_request uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.withdraw_join_request(p_request uuid) TO authenticated;

-- Name: TABLE admin_actions; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.admin_actions TO authenticated;
GRANT ALL ON TABLE public.admin_actions TO service_role;

-- Name: TABLE join_requests; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.join_requests TO authenticated;
GRANT ALL ON TABLE public.join_requests TO service_role;

-- Name: TABLE notifications; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.notifications TO authenticated;
GRANT ALL ON TABLE public.notifications TO service_role;

-- Name: TABLE profiles; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;

-- Name: COLUMN profiles.full_name; Type: ACL; Schema: public; Owner: -

GRANT UPDATE(full_name) ON TABLE public.profiles TO authenticated;

-- Name: COLUMN profiles.mobile; Type: ACL; Schema: public; Owner: -

GRANT UPDATE(mobile) ON TABLE public.profiles TO authenticated;

-- Name: TABLE public_profiles; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.public_profiles TO anon;
GRANT SELECT ON TABLE public.public_profiles TO authenticated;
GRANT SELECT ON TABLE public.public_profiles TO service_role;

-- Name: TABLE ride_participants; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.ride_participants TO authenticated;
GRANT ALL ON TABLE public.ride_participants TO service_role;

-- Name: TABLE ride_stops; Type: ACL; Schema: public; Owner: -

GRANT SELECT ON TABLE public.ride_stops TO anon;
GRANT SELECT ON TABLE public.ride_stops TO authenticated;
GRANT ALL ON TABLE public.ride_stops TO service_role;

-- PostgreSQL database dump complete

\unrestrict RI75V9K15mHg1ACteyeFUGzWiH2NJ2lBv9XDJaUM7Vht6qiaSqv7NegtOnyLzdc

