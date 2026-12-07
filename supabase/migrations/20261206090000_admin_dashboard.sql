-- RideH4 · Part 17: administrator dashboard and basic safety controls (demonstration scale).
--
-- Who is an administrator: profiles.role = 'admin' AND status = 'active' (public.is_admin()).
-- Nobody can make themselves an administrator: members may update only full_name and mobile
-- (column grants, Part 5), role is never taken from sign-up data, and promotion is done only by the
-- project owner in the Supabase dashboard / seed script (service role).
--
-- Every function below starts with public._require_admin(), so calling it as a member or visitor
-- fails with "Administrators only." even if someone bypasses the app's screens. Each moderation
-- action is written to public.admin_actions (who, what, when, why), which only admins can read.

-- 0. Helpers ------------------------------------------------------------------------------------
create or replace function public._require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrators only.' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;
revoke execute on function public._require_admin() from public, anon, authenticated;

create or replace function public._is_active_member(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = p_user and status = 'active');
$$;
revoke execute on function public._is_active_member(uuid) from public;
grant execute on function public._is_active_member(uuid) to anon, authenticated;

-- 1. Admin action log ----------------------------------------------------------------------------
create table if not exists public.admin_actions (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.profiles (id) on delete cascade,
  action      text not null check (action in (
                'user_suspended', 'user_reactivated', 'journey_removed',
                'journey_description_cleared', 'request_message_cleared')),
  target_type text not null check (target_type in ('user', 'journey', 'request')),
  target_id   uuid not null,
  summary     text not null,
  reason      text not null check (char_length(reason) between 3 and 200),
  created_at  timestamptz not null default now()
);
create index if not exists admin_actions_created_idx on public.admin_actions (created_at desc);
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated;
grant select on public.admin_actions to authenticated;          -- rows limited by the policy below
grant all on public.admin_actions to service_role;
drop policy if exists "Admins can read the admin log" on public.admin_actions;
create policy "Admins can read the admin log"
  on public.admin_actions for select to authenticated
  using (public.is_admin());

create or replace function public._log_admin_action(
  p_action text, p_type text, p_target uuid, p_summary text, p_reason text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_actions (admin_id, action, target_type, target_id, summary, reason)
  values ((select auth.uid()), p_action, p_type, p_target, p_summary, trim(p_reason));
$$;
revoke execute on function public._log_admin_action(text, text, uuid, text, text) from public, anon, authenticated;

create or replace function public._check_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_reason is null or char_length(trim(p_reason)) < 3 or char_length(trim(p_reason)) > 200 then
    raise exception 'Give a short reason (3 to 200 characters).';
  end if;
  return trim(p_reason);
end;
$$;

-- 2. Dashboard numbers ---------------------------------------------------------------------------
create or replace function public.admin_stats()
returns table (
  total_users int, active_users int, suspended_users int, administrators int,
  total_journeys int, published_journeys int, full_journeys int, confirmed_journeys int,
  completed_journeys int, cancelled_journeys int,
  pending_requests int, accepted_requests int, rejected_requests int,
  journeys_last_7_days int, requests_last_7_days int, admin_actions_last_7_days int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- 3. Recent platform activity (read-only feed built from existing records) ------------------------
create or replace function public.admin_recent_activity(p_limit int default 30)
returns table (happened_at timestamptz, kind text, summary text, ride_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
revoke execute on function public.admin_recent_activity(int) from public, anon;
grant execute on function public.admin_recent_activity(int) to authenticated;

-- 4. Suspend / reactivate a member (logged) --------------------------------------------------------
create or replace function public.admin_set_user_status(p_user uuid, p_suspend boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
revoke execute on function public.admin_set_user_status(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, boolean, text) to authenticated;

-- The Part 5 function had no reason or log; the app now uses admin_set_user_status only.
revoke execute on function public.admin_set_account_status(uuid, public.account_status) from authenticated;

-- 5. Remove (disable) a journey (logged) --------------------------------------------------------------
create or replace function public.admin_remove_ride(p_ride uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
revoke execute on function public.admin_remove_ride(uuid, text) from public, anon;
grant execute on function public.admin_remove_ride(uuid, text) to authenticated;

-- 6. Moderate text: a journey description or a request message (logged) ---------------------------
create or replace function public.admin_clear_ride_description(p_ride uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
revoke execute on function public.admin_clear_ride_description(uuid, text) from public, anon;
grant execute on function public.admin_clear_ride_description(uuid, text) to authenticated;

create or replace function public.admin_clear_request_message(p_request uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
revoke execute on function public.admin_clear_request_message(uuid, text) from public, anon;
grant execute on function public.admin_clear_request_message(uuid, text) to authenticated;

-- 7. Suspended members' journeys are hidden from visitors, search and Find Ride -------------------
drop policy if exists "Anyone can read open and full journeys" on public.rides;
create policy "Anyone can read open and full journeys"
  on public.rides for select to anon, authenticated
  using (status in ('open', 'full') and public._is_active_member(publisher_id));
