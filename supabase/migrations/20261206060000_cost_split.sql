-- RideH4 · Part 14: equal cost split (demonstration rule)
--
--   estimated contribution per participant = estimated total cost ÷ confirmed participants
--
-- Confirmed participants = the publisher + one per confirmed passenger seat (pending, rejected,
-- withdrawn and cancelled requests are not counted). Money is in integer paise: the share is
-- rounded down to the paise and the left-over paise (fewer than the number of participants) stay
-- with the publisher, so the shares add up exactly to the total and nobody is asked for more than
-- the equal share. The same rule is in src/lib/cost/split.ts.
--
-- Read-only, recalculated from live bookings on every call, so it changes as soon as a passenger
-- is accepted or cancels. Estimates only: RideH4 does not collect or transfer money.
--
-- This sits beside the distance-based share from Part 6 (estimate_contribution), which is what a
-- passenger travelling only part of the route is quoted. When everyone travels the whole route,
-- the two give the same amount.

create or replace function public.ride_cost_split(p_ride uuid)
returns table (
  total_cost_paise int,
  confirmed_passenger_seats int,
  confirmed_participants int,
  per_participant_paise int,
  remainder_paise int,
  publisher_paise int
)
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
       and (r.status in ('open', 'full') or r.publisher_id = (select auth.uid()) or public.is_admin()
            or exists (select 1 from public.ride_participants p2 where p2.ride_id = r.id and p2.passenger_id = (select auth.uid())))
  )
  select total,
         people - 1,
         people,
         case when people > 0 then total / people else null end,                     -- integer division = round down
         case when people > 0 then total - (total / people) * people else null end,
         case when people > 0 then total - (total / people) * (people - 1) else null end
    from r;
$$;
revoke execute on function public.ride_cost_split(uuid) from public;
grant execute on function public.ride_cost_split(uuid) to anon, authenticated;
