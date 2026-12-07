-- RideH4 · Part 16: notifications and ride history.
--
-- In-app notifications only (no SMS, email or push). Each event creates one row in
-- public.notifications for each affected user, through public._notify():
--
--   Event (Part 16 list)               type                    who is notified
--   1 New join request                 request_received        the publisher
--   2 Join request accepted            request_accepted        the passenger
--   3 Join request rejected            request_rejected        the passenger (also when a confirm closes the list)
--   4 Journey cancelled                ride_cancelled          everyone with a pending request or a seat
--   5 Journey status updated           ride_confirmed, ride_reopened, ride_completed, ride_updated (time change)
--                                                              passengers with a seat
--   6 Passenger participation updated  participant_cancelled   the publisher (passenger gave up a seat)
--                                      request_withdrawn       the publisher (passenger withdrew a request)
--
-- Only reopen_ride() was missing a notification; it is added here. Everything else is from
-- Parts 6, 10 and 15. Users can read and mark only their own notifications (RLS policy
-- "Users can read their own notifications" + mark_notifications_read() filters by auth.uid()),
-- and nobody can insert notifications directly: only these database functions create them.

create or replace function public.reopen_ride(p_ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
