-- Part 21: map support.
-- Coordinates for places that publishers pick on the map (places on the built-in
-- list already have coordinates in src/lib/places.ts). Used only to draw maps and
-- suggest road distances; matching still works on place names.

create table if not exists public.places (
  name_key    text primary key check (name_key = lower(btrim(name_key)) and char_length(name_key) between 1 and 80),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  lat         double precision not null check (lat between 6 and 37.5),
  lng         double precision not null check (lng between 68 and 97.5),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.places enable row level security;

drop policy if exists places_read_all on public.places;
create policy places_read_all on public.places for select to anon, authenticated using (true);

revoke all on public.places from anon, authenticated;
grant select (name_key, name, lat, lng) on public.places to anon, authenticated;

-- Save a picked place. Members only; the first saved coordinates for a name are kept.
create or replace function public.save_place(p_name text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if auth.uid() is null or not public._is_active_member(auth.uid()) then
    raise exception 'Please log in to save a place.';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Place names must be 1 to 80 characters.';
  end if;
  if p_lat is null or p_lng is null or p_lat not between 6 and 37.5 or p_lng not between 68 and 97.5 then
    raise exception 'Choose a place in India.';
  end if;
  insert into public.places (name_key, name, lat, lng, created_by)
  values (lower(v_name), v_name, round(p_lat::numeric, 5), round(p_lng::numeric, 5), auth.uid())
  on conflict (name_key) do nothing;
end;
$$;

revoke all on function public.save_place(text, double precision, double precision) from public, anon;
grant execute on function public.save_place(text, double precision, double precision) to authenticated;
