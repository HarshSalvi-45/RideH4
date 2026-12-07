-- RideH4 · Part 10 · Public summary of a publisher for the journey page
-- Requires the earlier migrations. Run once in the Supabase SQL Editor.
--
-- Returns only safe, public facts: display name (e.g. "Kunal M."), member since,
-- and journey counts. Never email, mobile or full name.

create or replace function public.publisher_summary(p_user uuid)
returns table (
  display_name        text,
  member_since        timestamptz,
  journeys_published  int,
  journeys_completed  int,
  passengers_carried  int
)
language sql
stable
security definer
set search_path = ''
as $$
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

revoke execute on function public.publisher_summary(uuid) from public;
grant execute on function public.publisher_summary(uuid) to anon, authenticated;
