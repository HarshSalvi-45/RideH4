-- RideH4 · Fictional sample journeys, requests and notifications
-- Run in Supabase: SQL Editor → New query → paste → Run (after both migrations and npm run seed:users).
-- Everything is created through the same database functions the app uses, so seats, shares and
-- notifications are consistent. Dates are set relative to today, so the journeys are always upcoming.
-- Safe to run again: it does nothing if the sample journeys already exist.
--
-- To remove the sample journeys later:
--   delete from public.notifications where ride_id in (select id from public.rides where description like 'Sample journey%');
--   delete from public.rides where description like 'Sample journey%';

do $$
declare
  v_aditi uuid; v_kunal uuid; v_neha uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  r1 uuid; r2 uuid; r3 uuid; r4 uuid; r5 uuid; r6 uuid;
  q uuid;
begin
  if exists (select 1 from public.rides where description like 'Sample journey%') then
    raise notice 'Sample journeys already exist. Nothing to do.';
    return;
  end if;

  select id into v_aditi from public.profiles where email = 'aditi@rideh4.example';
  select id into v_kunal from public.profiles where email = 'kunal@rideh4.example';
  select id into v_neha  from public.profiles where email = 'neha@rideh4.example';
  if v_aditi is null or v_kunal is null or v_neha is null then
    raise exception 'Sample accounts not found. Run npm run seed:users first.';
  end if;

  -- Journeys (published as each fictional member) ---------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  r1 := public.publish_ride('Pune', 'Sangli', v_today + 6, '08:30', 'car', 3, 238, 238000,
    'Sample journey. AC hatchback, one cabin bag each. Leaving from Swargate.',
    '[{"place_name":"Satara","km_from_origin":112,"planned_time":"10:45"},
      {"place_name":"Karad","km_from_origin":165,"planned_time":"11:40"}]');
  r2 := public.publish_ride('Pune', 'Mumbai', v_today + 7, '07:00', 'suv', 4, 150, 150000,
    'Sample journey. Expressway route, short tea stop at Lonavala.',
    '[{"place_name":"Lonavala","km_from_origin":65,"planned_time":"08:15"}]');

  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  r3 := public.publish_ride('Pune', 'Ahmednagar', v_today + 8, '18:15', 'car', 3, 120, 120000,
    'Sample journey. Evening drive after work. No smoking please.',
    '[{"place_name":"Shirur","km_from_origin":65,"planned_time":"19:30"}]');
  r5 := public.publish_ride('Pune', 'Nashik', v_today + 10, '06:30', 'suv', 5, 210, 210000,
    'Sample journey. Early start, plenty of luggage space.',
    '[{"place_name":"Chakan","km_from_origin":30,"planned_time":"07:10"}]');

  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  r4 := public.publish_ride('Pune', 'Kolhapur', v_today + 5, '09:00', 'car', 3, 230, 230000,
    'Sample journey. Going home for the weekend.',
    '[{"place_name":"Satara","km_from_origin":112,"planned_time":"11:15"},
      {"place_name":"Karad","km_from_origin":165,"planned_time":"12:10"}]');
  r6 := public.publish_ride('Satara', 'Pune', v_today + 9, '17:00', 'car', 2, 112, 100000,
    'Sample journey. Return trip, flexible on pickup point in Satara.', '[]');

  -- Requests ------------------------------------------------------------------
  -- Aditi: Pune → Satara on Kunal's Sangli journey (accepted)
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  q := public.request_to_join(r1, 0, 1, 1, 'Hi! Getting off at Satara bus stand if that works.');
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  perform public.respond_to_join_request(q, true, 'Sure, see you at Swargate.');

  -- Neha: Pune → Sangli on the same journey (pending)
  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  perform public.request_to_join(r1, 0, 3, 1, 'Going all the way to Sangli.');

  -- Neha: Lonavala → Mumbai on Kunal's Mumbai journey (accepted)
  q := public.request_to_join(r2, 1, 2, 1, null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  perform public.respond_to_join_request(q, true, null);

  -- Kunal: Pune → Ahmednagar on Aditi's journey (pending)
  perform public.request_to_join(r3, 0, 2, 1, 'Can I bring a small backpack?');

  -- Aditi: Satara → Kolhapur on Neha's journey (declined)
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  q := public.request_to_join(r4, 1, 3, 2, null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  perform public.respond_to_join_request(q, false, 'Sorry, only one seat free after Satara.');

  -- Kunal: Pune → Nashik on Aditi's journey (accepted)
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  q := public.request_to_join(r5, 0, 2, 2, null);
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  perform public.respond_to_join_request(q, true, null);

  perform set_config('request.jwt.claims', '', true);
  raise notice 'Created 6 sample journeys with requests.';
end;
$$;

-- Summary of what was created
select r.origin || ' → ' || r.destination as journey,
       to_char(r.departure_date, 'DD Mon') as date,
       pp.display_name as publisher,
       r.status::text as status,
       r.available_seats || ' of ' || r.total_seats as seats_free_whole_route,
       (select count(*) from public.join_requests jr where jr.ride_id = r.id) as requests
  from public.rides r
  join public.public_profiles pp on pp.id = r.publisher_id
 where r.description like 'Sample journey%'
 order by r.departure_date;
