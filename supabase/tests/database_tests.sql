-- RideH4 · Database tests (Parts 6–22)
-- Run in Supabase: SQL Editor → New query → paste → Run.
-- Needs all migrations (Parts 5, 6, 8, 9, 10, 13, 14, 15 and 16) and the sample accounts (npm run seed:users).
-- Acts as a visitor, members, a publisher and the administrator to check permissions and rules.
-- Creates its own test journeys and deletes them again at the end. Safe to run more than once.
-- Result: a table with one row per test. Every row should show passed = true.

create temp table if not exists rideh4_test_results (n serial, test text, passed boolean, detail text);
truncate rideh4_test_results;

create or replace function pg_temp.rec(p_test text, p_ok boolean, p_detail text default null)
returns void language sql as $$
  insert into rideh4_test_results (test, passed, detail) values (p_test, coalesce(p_ok, false), p_detail);
$$;

do $$
declare
  v_aditi uuid; v_kunal uuid; v_neha uuid; v_admin uuid;
  v_date  date := (now() at time zone 'Asia/Kolkata')::date + 5;
  v_ride  uuid; v_small uuid; v_edit uuid; v_req_e uuid; v_search uuid; v_req_s uuid; v_d2 date;
  v_req_a uuid; v_req_n uuid; v_req_sa uuid; v_req_sn uuid;
  v_life uuid; v_lr1 uuid; v_lr2 uuid; v_lr3 uuid;
  v_s1 uuid; v_s2 uuid; v_s3 uuid; v_s4 uuid; v_s5 uuid; v_q1 uuid; v_q2 uuid; v_q3 uuid; v_k int; v_c int;
  v_c1 uuid; v_c2 uuid; v_c3 uuid;
  v_l1 uuid; v_l2 uuid; v_l3 uuid; v_k_txt text;
  v_n1 uuid; v_n2 uuid; v_bool boolean; v_bool2 boolean;
  v_n int; v_m int; v_txt text; v_status text;
  c_tag   constant text := '__rideh4_test__';
  c_stops constant jsonb := '[{"place_name":"Satara","km_from_origin":112,"planned_time":"10:45"},
                              {"place_name":"Karad","km_from_origin":165,"planned_time":"11:40"}]';
begin
  -- Clean up anything left from an earlier run
  delete from public.admin_actions where reason like '%' || c_tag;
  delete from public.notifications where ride_id in (select id from public.rides where description in (c_tag, 'Updated by test'));
  delete from public.rides where description in (c_tag, 'Updated by test');

  select id into v_aditi from public.profiles where email = 'aditi@rideh4.example';
  select id into v_kunal from public.profiles where email = 'kunal@rideh4.example';
  select id into v_neha  from public.profiles where email = 'neha@rideh4.example';
  select id into v_admin from public.profiles where email = 'admin@rideh4.example' and role = 'admin';
  perform pg_temp.rec('01 Sample accounts exist (3 members + admin)',
    v_aditi is not null and v_kunal is not null and v_neha is not null and v_admin is not null,
    'Run npm run seed:users and make admin@rideh4.example an admin if this fails');
  if v_aditi is null or v_kunal is null or v_neha is null or v_admin is null then return; end if;

  -- 02 Publish a journey with two stops
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_ride := public.publish_ride('Pune', 'Sangli', v_date, '08:30', 'car', 3, 238, 238000, c_tag, c_stops);
    execute 'reset role';
    select count(*) into v_n from public.ride_stops where ride_id = v_ride;
    select available_seats into v_m from public.rides where id = v_ride;
    perform pg_temp.rec('02 Member can publish a journey with stops', v_n = 2 and v_m = 3, format('%s stops, %s seats', v_n, v_m));
  exception when others then
    perform pg_temp.rec('02 Member can publish a journey with stops', false, sqlerrm);
  end;

  -- 03-05 Publishing rules
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.publish_ride('Pune', 'Satara', (now() at time zone 'Asia/Kolkata')::date - 1, '08:00', 'car', 2, 112, 100000, c_tag, '[]');
    execute 'reset role';
    perform pg_temp.rec('03 Departure in the past is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('03 Departure in the past is refused', sqlerrm ilike '%future%', sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.publish_ride('Pune', 'Sangli', v_date, '08:00', 'car', 2, 238, 200000, c_tag,
      '[{"place_name":"Satara","km_from_origin":112},{"place_name":"satara","km_from_origin":120}]');
    execute 'reset role';
    perform pg_temp.rec('04 Repeated stop is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('04 Repeated stop is refused', sqlerrm ilike '%only once%', sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.publish_ride('Pune', 'Satara', v_date, '08:00', 'car', 2, 112, 200000, c_tag, '[]');
    execute 'reset role';
    perform pg_temp.rec('05 Cost above ₹15 per km is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('05 Cost above ₹15 per km is refused', sqlerrm ilike '%15 per km%', sqlerrm);
  end;

  -- 06 Direct table writes are blocked
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats,
                              available_seats, total_distance_km, estimated_total_cost_paise, description)
    values (v_aditi, 'Pune', 'Satara', v_date, '09:00', 2, 2, 112, 100000, c_tag);
    execute 'reset role';
    perform pg_temp.rec('06 Member cannot insert journeys directly', false, 'insert succeeded');
  exception when others then
    perform pg_temp.rec('06 Member cannot insert journeys directly', sqlerrm ilike '%permission denied%', sqlerrm);
  end;

  -- 07 Visitor can see public listings
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.rides where id = v_ride;
    select count(*) into v_m from public.ride_stops where ride_id = v_ride;
    execute 'reset role';
    perform pg_temp.rec('07 Visitor can read an open journey and its stops', v_n = 1 and v_m = 2, format('%s ride, %s stops', v_n, v_m));
  exception when others then
    perform pg_temp.rec('07 Visitor can read an open journey and its stops', false, sqlerrm);
  end;

  -- 08 Visitor cannot read requests
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.join_requests;
    execute 'reset role';
    perform pg_temp.rec('08 Visitor cannot read join requests', false, 'select succeeded');
  exception when others then
    perform pg_temp.rec('08 Visitor cannot read join requests', sqlerrm ilike '%permission denied%', sqlerrm);
  end;

  -- 09 Visitor cannot publish
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    perform public.publish_ride('Pune', 'Satara', v_date, '08:00', 'car', 2, 112, 100000, c_tag, '[]');
    execute 'reset role';
    perform pg_temp.rec('09 Visitor cannot publish', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('09 Visitor cannot publish', sqlerrm ilike '%permission denied%' or sqlerrm ilike '%log in%', sqlerrm);
  end;

  -- 10 Aditi asks to ride Pune → Satara (1 seat)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_req_a := public.request_to_join(v_ride, 0, 1, 1, 'Test request');
    select status::text, estimated_contribution_paise into v_status, v_n from public.join_requests where id = v_req_a;
    execute 'reset role';
    -- Pune → Satara costs ₹1,120 shared by publisher + Aditi = ₹560
    perform pg_temp.rec('10 Member can request part of a journey (estimate ₹560.00)', v_status = 'pending' and v_n = 56000, format('%s, %s paise', v_status, v_n));
  exception when others then
    perform pg_temp.rec('10 Member can request part of a journey (estimate ₹560.00)', false, sqlerrm);
  end;

  -- 11 Duplicate request refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.request_to_join(v_ride, 0, 2, 1, null);
    execute 'reset role';
    perform pg_temp.rec('11 Second active request on the same journey is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('11 Second active request on the same journey is refused', sqlerrm ilike '%already have a request%', sqlerrm);
  end;

  -- 12 Publisher cannot request own journey
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.request_to_join(v_ride, 0, 1, 1, null);
    execute 'reset role';
    perform pg_temp.rec('12 Publisher cannot request a seat on their own journey', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('12 Publisher cannot request a seat on their own journey', sqlerrm ilike '%own journey%', sqlerrm);
  end;

  -- 13 Publisher was notified
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.notifications where ride_id = v_ride and type = 'request_received';
    execute 'reset role';
    perform pg_temp.rec('13 Publisher gets a "new request" notification', v_n = 1, format('%s notification(s)', v_n));
  exception when others then
    perform pg_temp.rec('13 Publisher gets a "new request" notification', false, sqlerrm);
  end;

  -- 14 Other members cannot see the request
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.join_requests where ride_id = v_ride;
    execute 'reset role';
    perform pg_temp.rec('14 Another member cannot see someone else''s request', v_n = 0, format('%s visible', v_n));
  exception when others then
    perform pg_temp.rec('14 Another member cannot see someone else''s request', false, sqlerrm);
  end;

  -- 15 Only the publisher can accept
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_req_a, true, null);
    execute 'reset role';
    perform pg_temp.rec('15 Only the publisher can accept a request', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('15 Only the publisher can accept a request', sqlerrm ilike '%only the publisher%', sqlerrm);
  end;

  -- 16 Direct status change blocked
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.join_requests set status = 'accepted' where id = v_req_a;
    execute 'reset role';
    perform pg_temp.rec('16 Request status cannot be changed directly', false, 'update succeeded');
  exception when others then
    perform pg_temp.rec('16 Request status cannot be changed directly', sqlerrm ilike '%permission denied%', sqlerrm);
  end;

  -- 17 Publisher accepts: seat reserved on segment 1 only
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_req_a, true, null);
    execute 'reset role';
    select string_agg(free::text, ',' order by segment_index) into v_txt from public.ride_segment_seats(v_ride);
    select count(*) into v_n from public.ride_participants where ride_id = v_ride and status = 'confirmed';
    perform pg_temp.rec('17 Accepting reserves a seat only on the passenger''s stretch', v_txt = '2,3,3' and v_n = 1, 'free seats per stretch: ' || v_txt);
  exception when others then
    perform pg_temp.rec('17 Accepting reserves a seat only on the passenger''s stretch', false, sqlerrm);
  end;

  -- 18 Worked example from the requirements: Neha Pune → Sangli = ₹1,003.33
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_req_n := public.request_to_join(v_ride, 0, 3, 1, null);
    select estimated_contribution_paise into v_n from public.join_requests where id = v_req_n;
    execute 'reset role';
    perform pg_temp.rec('18 Cost split matches the worked example (₹1,003.33)', v_n = 100333, format('%s paise', v_n));
  exception when others then
    perform pg_temp.rec('18 Cost split matches the worked example (₹1,003.33)', false, sqlerrm);
  end;

  -- 19 Accept Neha; Aditi's agreed share never rises
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_req_n, true, null);
    execute 'reset role';
    select agreed_contribution_paise into v_n from public.ride_participants where join_request_id = v_req_a;
    select agreed_contribution_paise into v_m from public.ride_participants where join_request_id = v_req_n;
    perform pg_temp.rec('19 Second passenger accepted; first passenger''s agreed share unchanged', v_n = 56000 and v_m = 100333, format('Aditi %s, Neha %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('19 Second passenger accepted; first passenger''s agreed share unchanged', false, sqlerrm);
  end;

  -- 20 Overbooking is impossible: 1-seat journey, two requests, two accepts
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_small := public.publish_ride('Pune', 'Mumbai', v_date + 1, '07:00', 'suv', 1, 150, 150000, c_tag,
      '[{"place_name":"Lonavala","km_from_origin":65}]');
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    v_req_sa := public.request_to_join(v_small, 0, 2, 1, null);
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    v_req_sn := public.request_to_join(v_small, 0, 1, 1, null);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    perform public.respond_to_join_request(v_req_sa, true, null);
    execute 'reset role';
  exception when others then
    perform pg_temp.rec('20 Overbooking setup', false, sqlerrm);
  end;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_req_sn, true, null);
    execute 'reset role';
    perform pg_temp.rec('20 A full stretch cannot be overbooked', false, 'second accept succeeded');
  exception when others then
    perform pg_temp.rec('20 A full stretch cannot be overbooked', (sqlerrm ilike '%not enough seats on pune%' or sqlerrm ilike '%journey is full%'), sqlerrm);
  end;

  -- 21 Journey shows as full and stays visible
  begin
    select status::text, available_seats into v_status, v_n from public.rides where id = v_small;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_m from public.rides where id = v_small;
    execute 'reset role';
    perform pg_temp.rec('21 Fully booked journey is marked Full and still listed', v_status = 'full' and v_n = 0 and v_m = 1, format('%s, %s free, visible %s', v_status, v_n, v_m));
  exception when others then
    perform pg_temp.rec('21 Fully booked journey is marked Full and still listed', false, sqlerrm);
  end;

  -- 22 Notifications are private
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.notifications where user_id = v_kunal;
    select count(*) into v_m from public.notifications where user_id = v_aditi and type = 'request_accepted';
    execute 'reset role';
    perform pg_temp.rec('22 Members see only their own notifications', v_n = 0 and v_m >= 2, format('Kunal''s visible: %s, own accepted: %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('22 Members see only their own notifications', false, sqlerrm);
  end;

  -- 23 Cancelling a seat frees it
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_participation(v_small);
    execute 'reset role';
    select status::text, available_seats into v_status, v_n from public.rides where id = v_small;
    perform pg_temp.rec('23 Cancelling a seat frees it and reopens the journey', v_status = 'open' and v_n = 1, format('%s, %s free', v_status, v_n));
  exception when others then
    perform pg_temp.rec('23 Cancelling a seat frees it and reopens the journey', false, sqlerrm);
  end;

  -- 24 Withdraw a pending request
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.withdraw_join_request(v_req_sn);
    execute 'reset role';
    select status::text into v_status from public.join_requests where id = v_req_sn;
    perform pg_temp.rec('24 Passenger can withdraw a pending request', v_status = 'withdrawn', v_status);
  exception when others then
    perform pg_temp.rec('24 Passenger can withdraw a pending request', false, sqlerrm);
  end;

  -- 25 Mark notifications read
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_n := public.mark_notifications_read(null);
    select count(*) into v_m from public.notifications where user_id = v_kunal and not is_read;
    execute 'reset role';
    perform pg_temp.rec('25 User can mark their notifications as read', v_n > 0 and v_m = 0, format('%s marked, %s unread', v_n, v_m));
  exception when others then
    perform pg_temp.rec('25 User can mark their notifications as read', false, sqlerrm);
  end;

  -- 26 Profiles stay private; display names are public
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.profiles;
    select display_name into v_txt from public.public_profiles where id = v_kunal;
    execute 'reset role';
    perform pg_temp.rec('26 Members read only their own profile; others show as display names', v_n = 1 and v_txt = 'Kunal M.', format('%s profile(s), "%s"', v_n, v_txt));
  exception when others then
    perform pg_temp.rec('26 Members read only their own profile; others show as display names', false, sqlerrm);
  end;

  -- 27 Admin can see all requests
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.join_requests where ride_id in (v_ride, v_small);
    execute 'reset role';
    perform pg_temp.rec('27 Administrator can read all requests', v_n = 4, format('%s requests', v_n));
  exception when others then
    perform pg_temp.rec('27 Administrator can read all requests', false, sqlerrm);
  end;

  -- 28 Only the publisher cancels; everyone involved is notified
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_ride(v_ride, 'Testing');
    execute 'reset role';
    perform pg_temp.rec('28a Only the publisher can cancel a journey', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('28a Only the publisher can cancel a journey', sqlerrm ilike '%only the publisher%', sqlerrm);
  end;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_ride(v_ride, 'Car needs repairs');
    execute 'reset role';
    select count(*) into v_n from public.notifications where ride_id = v_ride and type = 'ride_cancelled';
    select count(*) into v_m from public.ride_participants where ride_id = v_ride and status = 'confirmed';
    perform pg_temp.rec('28b Cancelled journey releases passengers and notifies them', v_n = 2 and v_m = 0, format('%s notified, %s still confirmed', v_n, v_m));
  exception when others then
    perform pg_temp.rec('28b Cancelled journey releases passengers and notifies them', false, sqlerrm);
  end;

  -- 29-34 Editing a journey (Part 8)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.update_ride(v_small, v_date + 2, '06:45', 'car', 2, 140000, c_tag);
    execute 'reset role';
    select departure_time::text || ', ' || total_seats || ' seats, ' || estimated_total_cost_paise
      into v_txt from public.rides where id = v_small;
    perform pg_temp.rec('29 Publisher can change date, time, seats and cost', v_txt = '06:45:00, 2 seats, 140000', v_txt);
  exception when others then
    perform pg_temp.rec('29 Publisher can change date, time, seats and cost', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.update_ride(v_small, v_date + 2, '09:00', 'car', 2, 100000, null);
    execute 'reset role';
    perform pg_temp.rec('30 Only the publisher can change a journey', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('30 Only the publisher can change a journey', sqlerrm ilike '%only the publisher%', sqlerrm);
  end;

  -- Setup for 31-33: a journey with 2 seats booked by Aditi
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_edit := public.publish_ride('Pune', 'Satara', v_date + 3, '10:00', 'car', 3, 112, 112000, c_tag, '[]');
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    v_req_e := public.request_to_join(v_edit, 0, 1, 2, null);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    perform public.respond_to_join_request(v_req_e, true, null);
    execute 'reset role';
  exception when others then
    perform pg_temp.rec('31 Setup', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.update_ride(v_edit, v_date + 3, '10:00', 'car', 1, 112000, c_tag);
    execute 'reset role';
    perform pg_temp.rec('31 Seats can''t go below seats already booked', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('31 Seats can''t go below seats already booked', sqlerrm ilike '%already booked%', sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.update_ride(v_edit, v_date + 3, '10:00', 'car', 3, 150000, c_tag);
    execute 'reset role';
    perform pg_temp.rec('32 Trip cost can''t go up after passengers are accepted', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('32 Trip cost can''t go up after passengers are accepted', sqlerrm ilike '%can''t go up%', sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.update_ride(v_edit, v_date + 3, '11:30', 'car', 3, 100000, c_tag);
    execute 'reset role';
    select count(*) into v_n from public.notifications where ride_id = v_edit and user_id = v_aditi and type = 'ride_updated';
    perform pg_temp.rec('33 Time change (and lower cost) accepted; passenger notified', v_n = 1, format('%s notification(s)', v_n));
  exception when others then
    perform pg_temp.rec('33 Time change (and lower cost) accepted; passenger notified', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.update_ride(v_ride, v_date + 4, '08:30', 'car', 3, 238000, c_tag);
    execute 'reset role';
    perform pg_temp.rec('34 A cancelled journey can''t be changed', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('34 A cancelled journey can''t be changed', sqlerrm ilike '%only an upcoming journey%', sqlerrm);
  end;

  -- 35-45 Search (Part 9): Kunal's Pune → Satara → Karad → Sangli, SUV, 2 seats, 09:15
  v_d2 := v_date + 4;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_search := public.publish_ride('Pune', 'Sangli', v_d2, '09:15', 'suv', 2, 238, 238000, c_tag, c_stops);
    execute 'reset role';
  exception when others then
    perform pg_temp.rec('35 Search setup', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select pickup_index || '-' || dropoff_index into v_txt from public.search_rides('Pune', 'satara', v_d2) where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('35 Visitor search Pune → Satara finds the longer Pune → Sangli journey', v_txt = '0-1', coalesce(v_txt, 'not found'));
  exception when others then
    perform pg_temp.rec('35 Visitor search Pune → Satara finds the longer Pune → Sangli journey', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select pickup_index || '-' || dropoff_index || ' ' || estimated_contribution_paise into v_txt
      from public.search_rides(' Satara ', 'SANGLI', v_d2) where ride_id = v_search;
    execute 'reset role';
    -- Satara→Karad ₹530/2 + Karad→Sangli ₹730/2 = ₹630
    perform pg_temp.rec('36 Partial route Satara → Sangli matches, share ₹630', v_txt = '1-3 63000', coalesce(v_txt, 'not found'));
  exception when others then
    perform pg_temp.rec('36 Partial route Satara → Sangli matches, share ₹630', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides('Sangli', 'Pune', v_d2) where ride_id = v_search;
    select count(*) into v_m from public.search_rides('Pune', 'Kolhapur', v_d2) where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('37 Wrong direction and places not on the route don''t match', v_n = 0 and v_m = 0, format('reverse %s, off-route %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('37 Wrong direction and places not on the route don''t match', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides('Pune', 'Satara', v_d2, 1, 'car') where ride_id = v_search;
    select count(*) into v_m from public.search_rides('Pune', 'Satara', v_d2, 1, 'suv') where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('38 Vehicle filter works', v_n = 0 and v_m = 1, format('car %s, suv %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('38 Vehicle filter works', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides('Pune', 'Satara', v_d2, 1, null, '10:00', '12:00') where ride_id = v_search;
    select count(*) into v_m from public.search_rides('Pune', 'Satara', v_d2, 1, null, '09:00', '10:00') where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('39 Departure time range filter works', v_n = 0 and v_m = 1, format('10–12: %s, 9–10: %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('39 Departure time range filter works', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides('Pune', 'Satara', v_d2, 3) where ride_id = v_search;
    select count(*) into v_m from public.search_rides('Pune', 'Satara', v_d2 + 1) where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('40 Seats and date filters work', v_n = 0 and v_m = 0, format('3 seats: %s, other date: %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('40 Seats and date filters work', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides('Pune', 'Satara', v_d2, 1, 'suv', '09:00', '09:30', '09:15') where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('41 All filters work together', v_n = 1, format('%s match', v_n));
  exception when others then
    perform pg_temp.rec('41 All filters work together', false, sqlerrm);
  end;

  -- Book both seats Pune → Satara
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_req_s := public.request_to_join(v_search, 0, 1, 2, null);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    perform public.respond_to_join_request(v_req_s, true, null);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides('Pune', 'Satara', v_d2) where ride_id = v_search;
    select count(*) into v_m from public.search_rides('Satara', 'Sangli', v_d2) where ride_id = v_search;
    execute 'reset role';
    perform pg_temp.rec('42 Full stretch hidden, free later stretches still found', v_n = 0 and v_m = 1, format('Pune→Satara %s, Satara→Sangli %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('42 Full stretch hidden, free later stretches still found', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.search_rides(null, null, null) where ride_id = v_ride;
    execute 'reset role';
    perform pg_temp.rec('43 Cancelled journeys never appear', v_n = 0, format('%s found', v_n));
  exception when others then
    perform pg_temp.rec('43 Cancelled journeys never appear', false, sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    perform public.search_rides('Pune', 'pune', null);
    execute 'reset role';
    perform pg_temp.rec('44 Same pickup and drop-off is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('44 Same pickup and drop-off is refused', sqlerrm ilike '%must be different%', sqlerrm);
  end;

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    perform public.search_rides('Pune', 'Satara', null, 1, null, '12:00', '09:00');
    execute 'reset role';
    perform pg_temp.rec('45 Time range in the wrong order is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('45 Time range in the wrong order is refused', sqlerrm ilike '%before the latest%', sqlerrm);
  end;

  -- 46 Publisher summary (Part 10): public facts only
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select display_name || ', ' || journeys_published || ' published' into v_txt from public.publisher_summary(v_kunal);
    execute 'reset role';
    select count(*) into v_n from information_schema.routines r
      join information_schema.parameters p on p.specific_name = r.specific_name
     where r.routine_name = 'publisher_summary' and p.parameter_mode = 'OUT'
       and p.parameter_name in ('email', 'mobile', 'full_name');
    perform pg_temp.rec('46 Visitor sees publisher summary without contact details', v_txt like 'Kunal M., %' and v_n = 0, v_txt);
  exception when others then
    perform pg_temp.rec('46 Visitor sees publisher summary without contact details', false, sqlerrm);
  end;

  -- ===================== Part 12: complete join request lifecycle =====================
  -- Kunal publishes Pune → Satara → Karad → Sangli with 2 seats
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_life := public.publish_ride('Pune', 'Sangli', v_date + 6, '07:30', 'car', 2, 238, 238000, c_tag, c_stops);
  execute 'reset role';

  -- 47 Passenger submits a request; publisher is notified
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_lr1 := public.request_to_join(v_life, 0, 2, 1, 'Lifecycle test');
    execute 'reset role';
    select count(*) into v_n from public.notifications where ride_id = v_life and user_id = v_kunal and type = 'request_received';
    select status::text into v_status from public.join_requests where id = v_lr1;
    perform pg_temp.rec('47 Lifecycle: passenger submits a request (pending, publisher notified)', v_status = 'pending' and v_n = 1, format('%s, %s notification(s)', v_status, v_n));
  exception when others then
    perform pg_temp.rec('47 Lifecycle: passenger submits a request (pending, publisher notified)', false, sqlerrm);
  end;

  -- 48 Passenger sees their own request status
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select status::text into v_status from public.join_requests where id = v_lr1;
    execute 'reset role';
    perform pg_temp.rec('48 Lifecycle: passenger can see their request status', v_status = 'pending', v_status);
  exception when others then
    perform pg_temp.rec('48 Lifecycle: passenger can see their request status', false, sqlerrm);
  end;

  -- 49 Publisher sees the incoming request
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.join_requests where ride_id = v_life and status = 'pending';
    execute 'reset role';
    perform pg_temp.rec('49 Lifecycle: publisher can see incoming requests', v_n = 1, format('%s visible', v_n));
  exception when others then
    perform pg_temp.rec('49 Lifecycle: publisher can see incoming requests', false, sqlerrm);
  end;

  -- 50 Another member can neither see nor withdraw it
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.join_requests where id = v_lr1;
    begin
      perform public.withdraw_join_request(v_lr1);
      v_txt := 'withdraw was accepted';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    perform pg_temp.rec('50 Lifecycle: another member cannot see or withdraw the request', v_n = 0 and v_txt ilike '%not found%', format('%s visible; %s', v_n, v_txt));
  exception when others then
    perform pg_temp.rec('50 Lifecycle: another member cannot see or withdraw the request', false, sqlerrm);
  end;

  -- 51 Passenger cannot accept their own request
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_lr1, true, null);
    execute 'reset role';
    perform pg_temp.rec('51 Lifecycle: passenger cannot accept their own request', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('51 Lifecycle: passenger cannot accept their own request', sqlerrm ilike '%only the publisher%', sqlerrm);
  end;

  -- 52 Visitor cannot submit a request
  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    perform public.request_to_join(v_life, 0, 1, 1, null);
    execute 'reset role';
    perform pg_temp.rec('52 Lifecycle: visitor cannot submit a request', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('52 Lifecycle: visitor cannot submit a request', sqlerrm ilike '%permission denied%' or sqlerrm ilike '%log in%', sqlerrm);
  end;

  -- 53 Requests cannot be inserted directly (must go through request_to_join)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise)
    values (v_life, v_aditi, 0, 3, 1, 'accepted', 0);
    execute 'reset role';
    perform pg_temp.rec('53 Lifecycle: a request cannot be inserted directly as accepted', false, 'insert succeeded');
  exception when others then
    perform pg_temp.rec('53 Lifecycle: a request cannot be inserted directly as accepted', sqlerrm ilike '%permission denied%', sqlerrm);
  end;

  -- 54 Publisher declines with a note; passenger notified
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_lr1, false, 'Car is packed that day, sorry');
    execute 'reset role';
    select status::text, response_note into v_status, v_txt from public.join_requests where id = v_lr1;
    select count(*) into v_n from public.notifications where ride_id = v_life and user_id = v_neha and type = 'request_rejected';
    perform pg_temp.rec('54 Lifecycle: publisher declines with a note (passenger notified)', v_status = 'rejected' and v_txt like 'Car is packed%' and v_n = 1, format('%s, note "%s", %s notification(s)', v_status, v_txt, v_n));
  exception when others then
    perform pg_temp.rec('54 Lifecycle: publisher declines with a note (passenger notified)', false, sqlerrm);
  end;

  -- 55 A declined request cannot be accepted later
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_lr1, true, null);
    execute 'reset role';
    perform pg_temp.rec('55 Lifecycle: an answered request cannot be answered again', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('55 Lifecycle: an answered request cannot be answered again', sqlerrm ilike '%already been answered%', sqlerrm);
  end;

  -- 56 After a decline the passenger may ask again
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_lr2 := public.request_to_join(v_life, 0, 2, 1, 'Second try');
    select status::text into v_status from public.join_requests where id = v_lr2;
    execute 'reset role';
    perform pg_temp.rec('56 Lifecycle: after a decline the passenger can send a new request', v_status = 'pending', v_status);
  exception when others then
    perform pg_temp.rec('56 Lifecycle: after a decline the passenger can send a new request', false, sqlerrm);
  end;

  -- 57 Duplicate while pending refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.request_to_join(v_life, 1, 3, 1, null);
    execute 'reset role';
    perform pg_temp.rec('57 Lifecycle: duplicate request while one is pending is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('57 Lifecycle: duplicate request while one is pending is refused', sqlerrm ilike '%already have a request%', sqlerrm);
  end;

  -- 58 Publisher accepts: seat reserved on the passenger's stretches only, passenger notified
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_lr2, true, 'See you at Swargate');
    execute 'reset role';
    select status::text into v_status from public.join_requests where id = v_lr2;
    select string_agg(free::text, ',' order by segment_index) into v_txt from public.ride_segment_seats(v_life);
    select count(*) into v_n from public.notifications where ride_id = v_life and user_id = v_neha and type = 'request_accepted';
    select count(*) into v_m from public.ride_participants where join_request_id = v_lr2 and status = 'confirmed';
    perform pg_temp.rec('58 Lifecycle: publisher accepts (seat reserved, passenger notified)', v_status = 'accepted' and v_txt = '1,1,2' and v_n = 1 and v_m = 1, format('%s, free %s, %s notification(s)', v_status, v_txt, v_n));
  exception when others then
    perform pg_temp.rec('58 Lifecycle: publisher accepts (seat reserved, passenger notified)', false, sqlerrm);
  end;

  -- 59 Duplicate after acceptance refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.request_to_join(v_life, 0, 3, 1, null);
    execute 'reset role';
    perform pg_temp.rec('59 Lifecycle: duplicate request after acceptance is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('59 Lifecycle: duplicate request after acceptance is refused', sqlerrm ilike '%already have a request%', sqlerrm);
  end;

  -- 60 An accepted request cannot be withdrawn (the passenger cancels the seat instead)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.withdraw_join_request(v_lr2);
    execute 'reset role';
    perform pg_temp.rec('60 Lifecycle: an accepted request cannot be withdrawn', false, 'was withdrawn');
  exception when others then
    perform pg_temp.rec('60 Lifecycle: an accepted request cannot be withdrawn', sqlerrm ilike '%only a pending%', sqlerrm);
  end;

  -- 61 Passenger withdraws a pending request; publisher can no longer accept it
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_lr3 := public.request_to_join(v_life, 1, 3, 1, null);
    perform public.withdraw_join_request(v_lr3);
    execute 'reset role';
    select status::text into v_status from public.join_requests where id = v_lr3;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.respond_to_join_request(v_lr3, true, null);
      v_txt := 'accept was allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    perform pg_temp.rec('61 Lifecycle: withdrawn request cannot be accepted', v_status = 'withdrawn' and v_txt ilike '%already been answered or withdrawn%', format('%s; %s', v_status, v_txt));
  exception when others then
    perform pg_temp.rec('61 Lifecycle: withdrawn request cannot be accepted', false, sqlerrm);
  end;

  -- 62 Request for more seats than are free is refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.request_to_join(v_life, 0, 1, 2, null);
    execute 'reset role';
    perform pg_temp.rec('62 Lifecycle: request for more seats than are free is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('62 Lifecycle: request for more seats than are free is refused', sqlerrm ilike '%not enough free seats%', sqlerrm);
  end;

  -- 63 Publisher's note is limited to 200 characters
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_lr3 := public.request_to_join(v_life, 2, 3, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_lr3, false, repeat('x', 201));
    execute 'reset role';
    perform pg_temp.rec('63 Lifecycle: publisher note over 200 characters is refused', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('63 Lifecycle: publisher note over 200 characters is refused', sqlerrm ilike '%200 characters%', sqlerrm);
  end;

  -- ===================== Part 13: seat availability and overbooking =====================
  -- 64 Pending requests don't occupy seats (capacity 1)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_s1 := public.publish_ride('Pune', 'Satara', v_date + 7, '08:00', 'car', 1, 112, 112000, c_tag, '[]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_s1, 0, 1, 1, null);
    execute 'reset role';
    select total_seats, occupied_seats, remaining_seats into v_n, v_m, v_k from public.ride_seat_summary(v_s1);
    perform pg_temp.rec('64 Seats: a pending request does not occupy a seat', v_n = 1 and v_m = 0 and v_k = 1, format('total %s, occupied %s, remaining %s', v_n, v_m, v_k));
  exception when others then
    perform pg_temp.rec('64 Seats: a pending request does not occupy a seat', false, sqlerrm);
  end;

  -- 65 Rejected requests don't occupy seats
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q2 := public.request_to_join(v_s1, 0, 1, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q2, false, null);
    execute 'reset role';
    select remaining_seats into v_k from public.ride_seat_summary(v_s1);
    perform pg_temp.rec('65 Seats: a rejected request does not occupy a seat', v_k = 1, format('remaining %s', v_k));
  exception when others then
    perform pg_temp.rec('65 Seats: a rejected request does not occupy a seat', false, sqlerrm);
  end;

  -- 66 Accepting takes the seat: remaining 0, journey full
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);
    execute 'reset role';
    select occupied_seats, remaining_seats into v_m, v_k from public.ride_seat_summary(v_s1);
    select available_seats, status::text into v_n, v_status from public.rides where id = v_s1;
    perform pg_temp.rec('66 Seats: accepting takes the last seat (available 0, journey full)', v_m = 1 and v_k = 0 and v_n = 0 and v_status = 'full', format('occupied %s, remaining %s, available_seats %s, %s', v_m, v_k, v_n, v_status));
  exception when others then
    perform pg_temp.rec('66 Seats: accepting takes the last seat (available 0, journey full)', false, sqlerrm);
  end;

  -- 67 Accepting the same request twice changes nothing
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.respond_to_join_request(v_q1, true, null);
      v_txt := 'second accept allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    select count(*) into v_n from public.ride_participants where join_request_id = v_q1;
    select available_seats into v_m from public.rides where id = v_s1;
    perform pg_temp.rec('67 Seats: a request can be accepted only once (seat counted once)', v_txt ilike '%already been answered%' and v_n = 1 and v_m = 0, format('%s; %s participant row(s); available %s', v_txt, v_n, v_m));
  exception when others then
    perform pg_temp.rec('67 Seats: a request can be accepted only once (seat counted once)', false, sqlerrm);
  end;

  -- 68 Full journey: new request for the taken seat refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.request_to_join(v_s1, 0, 1, 1, null);
    execute 'reset role';
    perform pg_temp.rec('68 Seats: no request can be made for a seat that is taken', false, 'was accepted');
  exception when others then
    perform pg_temp.rec('68 Seats: no request can be made for a seat that is taken', sqlerrm ilike '%not taking requests%' or sqlerrm ilike '%journey is full%' or sqlerrm ilike '%not enough free seats%', sqlerrm);
  end;

  -- 69 Safety net: even a direct database insert can't overbook
  begin
    insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise)
    values (v_s1, v_neha, 0, 1, 1, 'accepted', 0) returning id into v_q3;
    insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats, agreed_contribution_paise)
    values (v_s1, v_neha, v_q3, 0, 1, 1, 0);
    perform pg_temp.rec('69 Seats: overbooking is blocked even for direct inserts (trigger)', false, 'overbooked');
  exception when others then
    perform pg_temp.rec('69 Seats: overbooking is blocked even for direct inserts (trigger)', sqlerrm ilike '%overbooking prevented%', sqlerrm);
  end;

  -- 70 available_seats can't go below 0 or above total
  begin
    begin
      update public.rides set available_seats = -1 where id = v_s1;
      v_txt := 'negative allowed';
    exception when others then
      v_txt := 'neg:' || sqlerrm;
    end;
    begin
      update public.rides set available_seats = 2 where id = v_s1;
      v_txt := v_txt || ' | above total allowed';
    exception when others then
      v_txt := v_txt || ' | high:' || sqlerrm;
    end;
    perform pg_temp.rec('70 Seats: available seats can''t be negative or above total', v_txt like 'neg:%available_seats_range%' and v_txt like '%high:%available_seats_range%', v_txt);
  exception when others then
    perform pg_temp.rec('70 Seats: available seats can''t be negative or above total', false, sqlerrm);
  end;

  -- 71 Cancelling a confirmed seat gives it back (journey open again)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_participation(v_s1);
    execute 'reset role';
    select remaining_seats, occupied_seats into v_k, v_m from public.ride_seat_summary(v_s1);
    select available_seats, status::text into v_n, v_status from public.rides where id = v_s1;
    perform pg_temp.rec('71 Seats: cancelling a confirmed seat restores it (journey open again)', v_k = 1 and v_m = 0 and v_n = 1 and v_status = 'open', format('remaining %s, available %s, %s', v_k, v_n, v_status));
  exception when others then
    perform pg_temp.rec('71 Seats: cancelling a confirmed seat restores it (journey open again)', false, sqlerrm);
  end;

  -- 72 Cancelling twice can't push seats above total
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.cancel_participation(v_s1);
      v_txt := 'second cancel allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    select available_seats into v_n from public.rides where id = v_s1;
    perform pg_temp.rec('72 Seats: cancelling twice can''t create an extra seat', v_txt ilike '%don''t have a seat%' and v_n = 1, format('%s; available %s', v_txt, v_n));
  exception when others then
    perform pg_temp.rec('72 Seats: cancelling twice can''t create an extra seat', false, sqlerrm);
  end;

  -- 73 Capacity 2: two requests, the bigger one accepted first, the other can no longer fit
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_s2 := public.publish_ride('Pune', 'Satara', v_date + 8, '08:00', 'car', 2, 112, 112000, c_tag, '[]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_s2, 0, 1, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q2 := public.request_to_join(v_s2, 0, 1, 2, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q2, true, null);
    begin
      perform public.respond_to_join_request(v_q1, true, null);
      v_txt := 'accepted too';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    select status::text into v_status from public.join_requests where id = v_q1;
    select occupied_seats, remaining_seats into v_m, v_k from public.ride_seat_summary(v_s2);
    perform pg_temp.rec('73 Seats: capacity 2, 2 seats accepted, a further accept is refused (request stays pending)', (v_txt ilike '%not enough seats%' or v_txt ilike '%journey is full%') and v_status = 'pending' and v_m = 2 and v_k = 0, format('%s; Aditi %s; occupied %s, remaining %s', v_txt, v_status, v_m, v_k));
  exception when others then
    perform pg_temp.rec('73 Seats: capacity 2, 2 seats accepted, a further accept is refused (request stays pending)', false, sqlerrm);
  end;

  -- 74 Capacity 3: 2 + 1 seats fill it, a third passenger is refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_s3 := public.publish_ride('Pune', 'Satara', v_date + 9, '08:00', 'car', 3, 112, 112000, c_tag, '[]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_s3, 0, 1, 2, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q2 := public.request_to_join(v_s3, 0, 1, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);
    perform public.respond_to_join_request(v_q2, true, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.request_to_join(v_s3, 0, 1, 1, null);
      v_txt := 'third passenger allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    select total_seats, occupied_seats, remaining_seats, confirmed_passengers into v_n, v_m, v_k, v_c from public.ride_seat_summary(v_s3);
    perform pg_temp.rec('74 Seats: capacity 3 filled by 2 + 1 seats, a third passenger is refused', v_n = 3 and v_m = 3 and v_k = 0 and v_c = 2 and v_txt not like '%allowed%', format('total %s, occupied %s, remaining %s, %s passengers; %s', v_n, v_m, v_k, v_c, v_txt));
  exception when others then
    perform pg_temp.rec('74 Seats: capacity 3 filled by 2 + 1 seats, a third passenger is refused', false, sqlerrm);
  end;

  -- 75 Total seats can't be set below the booked seats (function and direct update)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.update_ride(v_s3, v_date + 9, '08:00', 'car', 2, 112000, c_tag);
      v_txt := 'function allowed';
    exception when others then
      v_txt := 'fn:' || sqlerrm;
    end;
    execute 'reset role';
    begin
      update public.rides set total_seats = 2 where id = v_s3;
      v_txt := v_txt || ' | direct allowed';
    exception when others then
      v_txt := v_txt || ' | direct:' || sqlerrm;
    end;
    perform pg_temp.rec('75 Seats: total seats can''t go below booked seats', v_txt like 'fn:%already booked%' and v_txt like '%direct:%already booked%', v_txt);
  exception when others then
    perform pg_temp.rec('75 Seats: total seats can''t go below booked seats', false, sqlerrm);
  end;

  -- 76 Capacity 6 (largest): 4 + 2 seats fill it exactly
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_s4 := public.publish_ride('Pune', 'Satara', v_date + 10, '08:00', 'suv', 6, 112, 112000, c_tag, '[]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_s4, 0, 1, 4, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q2 := public.request_to_join(v_s4, 0, 1, 2, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);
    perform public.respond_to_join_request(v_q2, true, null);
    execute 'reset role';
    select occupied_seats, remaining_seats into v_m, v_k from public.ride_seat_summary(v_s4);
    select available_seats, status::text into v_n, v_status from public.rides where id = v_s4;
    perform pg_temp.rec('76 Seats: capacity 6 filled exactly by 4 + 2 seats', v_m = 6 and v_k = 0 and v_n = 0 and v_status = 'full', format('occupied %s, remaining %s, available %s, %s', v_m, v_k, v_n, v_status));
  exception when others then
    perform pg_temp.rec('76 Seats: capacity 6 filled exactly by 4 + 2 seats', false, sqlerrm);
  end;

  -- 77 Capacity 1 with a stop: the same seat is used twice on different stretches
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_s5 := public.publish_ride('Pune', 'Karad', v_date + 11, '08:00', 'car', 1, 165, 165000, c_tag,
              '[{"place_name":"Satara","km_from_origin":112,"planned_time":"10:00"}]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_s5, 0, 1, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q2 := public.request_to_join(v_s5, 1, 2, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);
    perform public.respond_to_join_request(v_q2, true, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.request_to_join(v_s5, 0, 2, 1, null);
      v_txt := 'whole route allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    select string_agg(free::text, ',' order by segment_index) into v_status from public.ride_segment_seats(v_s5);
    select occupied_seats, confirmed_passengers into v_m, v_c from public.ride_seat_summary(v_s5);
    perform pg_temp.rec('77 Seats: 1 seat shared by two passengers on different stretches, whole route then refused', v_status = '0,0' and v_m = 1 and v_c = 2 and v_txt not like '%allowed%', format('free per stretch %s, occupied %s, %s passengers; %s', v_status, v_m, v_c, v_txt));
  exception when others then
    perform pg_temp.rec('77 Seats: 1 seat shared by two passengers on different stretches, whole route then refused', false, sqlerrm);
  end;

  -- 78 Whole database check: no stretch of any journey is over capacity and stored availability matches bookings
  begin
    select count(*) into v_n
      from public.rides r, lateral public.ride_segment_seats(r.id) s
     where s.free < 0 or s.booked < 0;
    select count(*) into v_m
      from public.rides r
     where r.status in ('open', 'full')
       and r.available_seats <> greatest(0, least(r.total_seats, coalesce((select min(free) from public.ride_segment_seats(r.id)), r.total_seats)));
    perform pg_temp.rec('78 Seats: no journey is overbooked and every available count matches bookings', v_n = 0 and v_m = 0, format('%s overbooked stretch(es), %s mismatched journey(s)', v_n, v_m));
  exception when others then
    perform pg_temp.rec('78 Seats: no journey is overbooked and every available count matches bookings', false, sqlerrm);
  end;

  -- ===================== Part 14: equal cost split =====================
  -- 79 Requirements example: ₹600, publisher + 2 confirmed passengers = ₹200 each
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_c1 := public.publish_ride('Pune', 'Satara', v_date + 12, '08:00', 'car', 3, 112, 60000, c_tag, '[]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_c1, 0, 1, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q2 := public.request_to_join(v_c1, 0, 1, 1, null);
    execute 'reset role';
    -- 80 is checked here: two pending requests, nobody confirmed yet
    select confirmed_participants, per_participant_paise into v_n, v_m from public.ride_cost_split(v_c1);
    perform pg_temp.rec('80 Cost: pending requests are not counted as participants', v_n = 1 and v_m = 60000, format('%s participant(s), %s paise each', v_n, v_m));
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);
    perform public.respond_to_join_request(v_q2, true, null);
    execute 'reset role';
    select total_cost_paise, confirmed_participants, per_participant_paise, remainder_paise
      into v_k, v_n, v_m, v_c from public.ride_cost_split(v_c1);
    perform pg_temp.rec('79 Cost: ₹600 shared by publisher + 2 passengers = ₹200 each', v_k = 60000 and v_n = 3 and v_m = 20000 and v_c = 0, format('total %s, %s participants, %s paise each, remainder %s', v_k, v_n, v_m, v_c));
  exception when others then
    perform pg_temp.rec('79 Cost: ₹600 shared by publisher + 2 passengers = ₹200 each', false, sqlerrm);
  end;

  -- 81 Whole-route passenger's distance-based share equals the equal split
  begin
    select agreed_contribution_paise into v_n from public.ride_participants where join_request_id = v_q2;
    select per_participant_paise into v_m from public.ride_cost_split(v_c1);
    perform pg_temp.rec('81 Cost: for a whole-route passenger the distance share equals the equal split', v_n = v_m, format('agreed %s, equal %s', v_n, v_m));
  exception when others then
    perform pg_temp.rec('81 Cost: for a whole-route passenger the distance share equals the equal split', false, sqlerrm);
  end;

  -- 82 Cancelling updates the estimate (3 → 2 participants: ₹300 each)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_participation(v_c1);
    execute 'reset role';
    select confirmed_participants, per_participant_paise into v_n, v_m from public.ride_cost_split(v_c1);
    perform pg_temp.rec('82 Cost: the estimate updates when a passenger cancels', v_n = 2 and v_m = 30000, format('%s participants, %s paise each', v_n, v_m));
  exception when others then
    perform pg_temp.rec('82 Cost: the estimate updates when a passenger cancels', false, sqlerrm);
  end;

  -- 83 Uneven amount: ₹1,000 / 3 = ₹333.33 each, publisher ₹333.34, total exact
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_c2 := public.publish_ride('Pune', 'Satara', v_date + 13, '08:00', 'car', 3, 112, 100000, c_tag, '[]');
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_c2, 0, 1, 2, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);
    execute 'reset role';
    select confirmed_passenger_seats, confirmed_participants, per_participant_paise, remainder_paise, publisher_paise
      into v_c, v_n, v_m, v_k, v_txt from public.ride_cost_split(v_c2);
    perform pg_temp.rec('83 Cost: ₹1,000 among 3 rounds down to ₹333.33, publisher ₹333.34, adds up exactly',
      v_c = 2 and v_n = 3 and v_m = 33333 and v_k = 1 and v_txt::int = 33334 and v_m * 2 + v_txt::int = 100000,
      format('%s seats + publisher = %s, %s each, remainder %s, publisher %s', v_c, v_n, v_m, v_k, v_txt));
  exception when others then
    perform pg_temp.rec('83 Cost: ₹1,000 among 3 rounds down to ₹333.33, publisher ₹333.34, adds up exactly', false, sqlerrm);
  end;

  -- 84 Publisher alone: whole estimate, no division by zero
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_c3 := public.publish_ride('Pune', 'Satara', v_date + 14, '08:00', 'car', 2, 112, 112000, c_tag, '[]');
    execute 'reset role';
    select confirmed_participants, per_participant_paise into v_n, v_m from public.ride_cost_split(v_c3);
    perform pg_temp.rec('84 Cost: publisher alone carries the whole estimate', v_n = 1 and v_m = 112000, format('%s participant, %s paise', v_n, v_m));
  exception when others then
    perform pg_temp.rec('84 Cost: publisher alone carries the whole estimate', false, sqlerrm);
  end;

  -- 85 Visitors see the split of open journeys, not of cancelled ones
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_ride(v_c3, 'Test cancellation');
    execute 'reset role';
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.ride_cost_split(v_c2);
    select count(*) into v_m from public.ride_cost_split(v_c3);
    execute 'reset role';
    perform pg_temp.rec('85 Cost: visitors see the split of open journeys only', v_n = 1 and v_m = 0, format('open %s row, cancelled %s rows', v_n, v_m));
  exception when others then
    perform pg_temp.rec('85 Cost: visitors see the split of open journeys only', false, sqlerrm);
  end;

  -- ===================== Part 15: journey status management =====================
  -- Setup: Kunal publishes a 2-seat journey; Aditi is accepted, Neha is pending
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_l1 := public.publish_ride('Pune', 'Satara', v_date + 15, '08:00', 'car', 2, 112, 112000, c_tag, '[]');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_q1 := public.request_to_join(v_l1, 0, 1, 1, null);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_q2 := public.request_to_join(v_l1, 0, 1, 1, null);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.respond_to_join_request(v_q1, true, null);
  execute 'reset role';

  -- 86 A new journey starts as Published (open)
  select status::text into v_status from public.rides where id = v_l1;
  perform pg_temp.rec('86 Status: a new journey starts as Published (open)', v_status = 'open', v_status);

  -- 87 A passenger can't change the journey status
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.confirm_ride(v_l1);
    execute 'reset role';
    perform pg_temp.rec('87 Status: a passenger can''t confirm the publisher''s journey', false, 'was allowed');
  exception when others then
    perform pg_temp.rec('87 Status: a passenger can''t confirm the publisher''s journey', sqlerrm ilike '%only the publisher%', sqlerrm);
  end;

  -- 88 Visitors can't call status functions; members can't update the status column directly
  begin
    begin
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      execute 'set local role anon';
      perform public.complete_ride(v_l1);
      v_txt := 'visitor allowed';
    exception when others then
      v_txt := 'visitor: ' || sqlerrm;
    end;
    execute 'reset role';
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      update public.rides set status = 'completed' where id = v_l1;
      v_txt := v_txt || ' | direct update allowed';
    exception when others then
      v_txt := v_txt || ' | direct: ' || sqlerrm;
    end;
    execute 'reset role';
    perform pg_temp.rec('88 Status: no status change without the server functions', v_txt like 'visitor: %permission denied%' and v_txt like '%direct: %permission denied%', v_txt);
  exception when others then
    perform pg_temp.rec('88 Status: no status change without the server functions', false, sqlerrm);
  end;

  -- 89 Published → Confirmed: pending requests declined, passengers told
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.confirm_ride(v_l1);
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l1;
    select status::text into v_txt from public.join_requests where id = v_q2;
    select count(*) into v_n from public.notifications where ride_id = v_l1 and user_id = v_aditi and type = 'ride_confirmed';
    perform pg_temp.rec('89 Status: Published → Confirmed (pending request declined, passenger notified)', v_status = 'confirmed' and v_txt = 'rejected' and v_n = 1, format('journey %s, Neha''s request %s, %s notification(s)', v_status, v_txt, v_n));
  exception when others then
    perform pg_temp.rec('89 Status: Published → Confirmed (pending request declined, passenger notified)', false, sqlerrm);
  end;

  -- 90 A confirmed journey takes no new requests and is hidden from visitors and search
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.request_to_join(v_l1, 0, 1, 1, null);
      v_txt := 'request allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    select count(*) into v_n from public.rides where id = v_l1;
    select count(*) into v_m from public.search_rides('Pune', 'Satara', v_date + 15, 1) where ride_id = v_l1;
    execute 'reset role';
    perform pg_temp.rec('90 Status: a Confirmed journey takes no requests and isn''t listed as available', v_txt ilike '%confirmed this journey%' and v_n = 0 and v_m = 0, format('%s; visible to visitors %s, in search %s', v_txt, v_n, v_m));
  exception when others then
    perform pg_temp.rec('90 Status: a Confirmed journey takes no requests and isn''t listed as available', false, sqlerrm);
  end;

  -- 91 A passenger can still see a confirmed journey they joined
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select status::text into v_status from public.rides where id = v_l1;
    execute 'reset role';
    perform pg_temp.rec('91 Status: a passenger can see the latest status of a journey they joined', v_status = 'confirmed', coalesce(v_status, 'not visible'));
  exception when others then
    perform pg_temp.rec('91 Status: a passenger can see the latest status of a journey they joined', false, sqlerrm);
  end;

  -- 92 A journey can't be completed before it leaves
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.complete_ride(v_l1);
    execute 'reset role';
    perform pg_temp.rec('92 Status: Confirmed → Completed is refused before departure', false, 'was allowed');
  exception when others then
    perform pg_temp.rec('92 Status: Confirmed → Completed is refused before departure', sqlerrm ilike '%only after its departure time%', sqlerrm);
  end;

  -- 93 Confirmed → Published (reopen): requests accepted again
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.reopen_ride(v_l1);
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q3 := public.request_to_join(v_l1, 0, 1, 1, null);
    execute 'reset role';
    perform pg_temp.rec('93 Status: Confirmed → Published (reopened, takes requests again)', v_status = 'open' and v_q3 is not null, v_status);
  exception when others then
    perform pg_temp.rec('93 Status: Confirmed → Published (reopened, takes requests again)', false, sqlerrm);
  end;

  -- 94 Published → Full (automatic) and a Full journey refuses more participants
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q3, true, null);
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.request_to_join(v_l1, 0, 1, 1, null);
      v_txt := 'request allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    perform pg_temp.rec('94 Status: Published → Full when the last seat goes; Full takes no more participants', v_status = 'full' and v_txt ilike '%journey is full%', format('%s; %s', v_status, v_txt));
  exception when others then
    perform pg_temp.rec('94 Status: Published → Full when the last seat goes; Full takes no more participants', false, sqlerrm);
  end;

  -- 95 Full → Confirmed, and reopening a full journey goes back to Full (not Published)
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.confirm_ride(v_l1);
    select status::text into v_txt from public.rides where id = v_l1;
    perform public.reopen_ride(v_l1);
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l1;
    perform pg_temp.rec('95 Status: Full → Confirmed → reopened returns to Full', v_txt = 'confirmed' and v_status = 'full', format('%s then %s', v_txt, v_status));
  exception when others then
    perform pg_temp.rec('95 Status: Full → Confirmed → reopened returns to Full', false, sqlerrm);
  end;

  -- 96 Full → Published (automatic) when a passenger gives up a seat
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_participation(v_l1);
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l1;
    perform pg_temp.rec('96 Status: Full → Published when a seat is given back', v_status = 'open', v_status);
  exception when others then
    perform pg_temp.rec('96 Status: Full → Published when a seat is given back', false, sqlerrm);
  end;

  -- 97 On a Confirmed journey a passenger can still give up the seat; the journey stays Confirmed
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.confirm_ride(v_l1);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_participation(v_l1);
    execute 'reset role';
    select status::text, available_seats into v_status, v_n from public.rides where id = v_l1;
    perform pg_temp.rec('97 Status: a seat given up on a Confirmed journey is freed; status stays Confirmed', v_status = 'confirmed' and v_n = 2, format('%s, %s seats free', v_status, v_n));
  exception when others then
    perform pg_temp.rec('97 Status: a seat given up on a Confirmed journey is freed; status stays Confirmed', false, sqlerrm);
  end;

  -- 98 Confirmed → Cancelled
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_ride(v_l1, 'Car not available');
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l1;
    perform pg_temp.rec('98 Status: Confirmed → Cancelled', v_status = 'cancelled', v_status);
  exception when others then
    perform pg_temp.rec('98 Status: Confirmed → Cancelled', false, sqlerrm);
  end;

  -- 99 Cancelled is final: confirm, reopen, complete and a direct change are all refused
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_n := 0;
    begin perform public.confirm_ride(v_l1); exception when others then v_n := v_n + 1; end;
    begin perform public.reopen_ride(v_l1); exception when others then v_n := v_n + 1; end;
    begin perform public.complete_ride(v_l1); exception when others then v_n := v_n + 1; end;
    begin perform public.cancel_ride(v_l1, 'Again'); exception when others then v_n := v_n + 1; end;
    execute 'reset role';
    begin
      update public.rides set status = 'open' where id = v_l1;          -- even the database owner
      v_txt := 'direct change allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    perform pg_temp.rec('99 Status: Cancelled is final (4 actions and a direct change refused)', v_n = 4 and v_txt ilike '%can''t go from Cancelled to Published%', format('%s of 4 refused; %s', v_n, v_txt));
  exception when others then
    perform pg_temp.rec('99 Status: Cancelled is final (4 actions and a direct change refused)', false, sqlerrm);
  end;

  -- Setup for completion: a journey that left yesterday (inserted directly, publish_ride refuses past dates)
  insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                            total_distance_km, estimated_total_cost_paise, description)
  values (v_kunal, 'Pune', 'Satara', (now() at time zone 'Asia/Kolkata')::date - 1, '09:00', 2, 2, 112, 100000, c_tag)
  returning id into v_l2;
  insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise)
  values (v_l2, v_aditi, 0, 1, 1, 'accepted', 50000) returning id into v_q1;
  insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats, agreed_contribution_paise)
  values (v_l2, v_aditi, v_q1, 0, 1, 1, 50000);
  insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise)
  values (v_l2, v_neha, 0, 1, 1, 'pending', 50000) returning id into v_q2;

  -- 100 A departed journey can't be confirmed any more
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.confirm_ride(v_l2);
    execute 'reset role';
    perform pg_temp.rec('100 Status: Published → Confirmed is refused after departure', false, 'was allowed');
  exception when others then
    perform pg_temp.rec('100 Status: Published → Confirmed is refused after departure', sqlerrm ilike '%only before it leaves%', sqlerrm);
  end;

  -- 101 Published → Completed after departure: passenger keeps the journey, pending request expires
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.complete_ride(v_l2);
      v_txt := 'passenger allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.complete_ride(v_l2);
    execute 'reset role';
    select status::text into v_status from public.rides where id = v_l2;
    select count(*) into v_n from public.ride_participants where ride_id = v_l2 and status = 'confirmed';
    select status::text into v_k_txt from public.join_requests where id = v_q2;
    select count(*) into v_m from public.notifications where ride_id = v_l2 and user_id = v_aditi and type = 'ride_completed';
    perform pg_temp.rec('101 Status: Published → Completed after departure (publisher only; moves to history)',
      v_txt ilike '%only the publisher%' and v_status = 'completed' and v_n = 1 and v_k_txt = 'expired' and v_m = 1,
      format('passenger: %s; journey %s, %s passenger kept, pending request %s, %s notification(s)', v_txt, v_status, v_n, v_k_txt, v_m));
  exception when others then
    perform pg_temp.rec('101 Status: Published → Completed after departure (publisher only; moves to history)', false, sqlerrm);
  end;

  -- 102 Completed is final
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.cancel_ride(v_l2, 'Too late');
      v_txt := 'cancel allowed';
    exception when others then
      v_txt := sqlerrm;
    end;
    execute 'reset role';
    begin
      update public.rides set status = 'confirmed' where id = v_l2;
      v_txt := v_txt || ' | direct allowed';
    exception when others then
      v_txt := v_txt || ' | ' || sqlerrm;
    end;
    perform pg_temp.rec('102 Status: Completed is final', v_txt ilike '%can be cancelled%' and v_txt ilike '%can''t go from Completed to Confirmed%', v_txt);
  exception when others then
    perform pg_temp.rec('102 Status: Completed is final', false, sqlerrm);
  end;

  -- 103 Invalid jumps are refused at table level: Published → Completed before departure, → Started
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_l3 := public.publish_ride('Pune', 'Satara', v_date + 16, '08:00', 'car', 2, 112, 112000, c_tag, '[]');
    execute 'reset role';
    v_n := 0;
    begin update public.rides set status = 'completed' where id = v_l3; exception when others then v_n := v_n + 1; end;
    begin update public.rides set status = 'started' where id = v_l3; exception when others then v_n := v_n + 1; end;
    begin update public.rides set status = 'expired' where id = v_l3; exception when others then v_n := v_n + 1; end;
    select status::text into v_status from public.rides where id = v_l3;
    perform pg_temp.rec('103 Status: invalid jumps are refused even for direct database changes', v_n = 3 and v_status = 'open', format('%s of 3 refused, still %s', v_n, v_status));
  exception when others then
    perform pg_temp.rec('103 Status: invalid jumps are refused even for direct database changes', false, sqlerrm);
  end;

  -- 104 Request status is separate from journey status
  begin
    select count(*) into v_n from information_schema.columns
     where table_schema = 'public'
       and ((table_name = 'rides' and column_name = 'status' and udt_name = 'ride_status')
         or (table_name = 'join_requests' and column_name = 'status' and udt_name = 'request_status'));
    select string_agg(e.enumlabel, ',' order by e.enumsortorder) into v_txt
      from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'ride_status';
    perform pg_temp.rec('104 Status: journey and request statuses are separate types', v_n = 2 and v_txt like '%confirmed%', v_txt);
  exception when others then
    perform pg_temp.rec('104 Status: journey and request statuses are separate types', false, sqlerrm);
  end;

  -- ===================== Part 16: notifications and ride history =====================
  -- Setup: Kunal publishes; Aditi and Neha ask to join
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_n1 := public.publish_ride('Pune', 'Satara', v_date + 17, '08:00', 'car', 3, 112, 112000, c_tag, '[]');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_q1 := public.request_to_join(v_n1, 0, 1, 1, null);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_q2 := public.request_to_join(v_n1, 0, 1, 1, null);
  execute 'reset role';

  -- 105 New join request → one notification for the publisher, linked to the journey
  select count(*) into v_n from public.notifications where ride_id = v_n1 and user_id = v_kunal and type = 'request_received';
  select count(*) into v_m from public.notifications where ride_id = v_n1 and type = 'request_received' and user_id <> v_kunal;
  perform pg_temp.rec('105 Notify: new join request → the publisher only (one per request)', v_n = 2 and v_m = 0, format('%s for publisher, %s for others', v_n, v_m));

  -- 106 Accepted → the passenger; 107 Rejected → the passenger
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, 'Welcome');
    perform public.respond_to_join_request(v_q2, false, 'Sorry');
    execute 'reset role';
    select count(*) into v_n from public.notifications where ride_id = v_n1 and user_id = v_aditi and type = 'request_accepted';
    select count(*) into v_m from public.notifications where ride_id = v_n1 and user_id = v_neha and type = 'request_rejected';
    perform pg_temp.rec('106 Notify: request accepted → that passenger', v_n = 1, format('%s', v_n));
    perform pg_temp.rec('107 Notify: request rejected → that passenger', v_m = 1, format('%s', v_m));
  exception when others then
    perform pg_temp.rec('106 Notify: request accepted → that passenger', false, sqlerrm);
  end;

  -- 108 Journey status updated: confirm, reopen → the passenger with a seat, once each
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.confirm_ride(v_n1);
    perform public.reopen_ride(v_n1);
    execute 'reset role';
    select count(*) filter (where type = 'ride_confirmed'), count(*) filter (where type = 'ride_reopened')
      into v_n, v_m from public.notifications where ride_id = v_n1 and user_id = v_aditi;
    select count(*) into v_k from public.notifications where ride_id = v_n1 and user_id = v_neha and type in ('ride_confirmed', 'ride_reopened');
    perform pg_temp.rec('108 Notify: journey status updated (confirmed, reopened) → passengers with a seat only', v_n = 1 and v_m = 1 and v_k = 0, format('Aditi: confirmed %s, reopened %s; Neha (rejected) %s', v_n, v_m, v_k));
  exception when others then
    perform pg_temp.rec('108 Notify: journey status updated (confirmed, reopened) → passengers with a seat only', false, sqlerrm);
  end;

  -- 109 Passenger participation updated: Aditi gives up her seat → the publisher
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.cancel_participation(v_n1);
    execute 'reset role';
    select count(*) into v_n from public.notifications where ride_id = v_n1 and user_id = v_kunal and type = 'participant_cancelled';
    perform pg_temp.rec('109 Notify: passenger participation updated (seat given up) → the publisher', v_n = 1, format('%s', v_n));
  exception when others then
    perform pg_temp.rec('109 Notify: passenger participation updated (seat given up) → the publisher', false, sqlerrm);
  end;

  -- 110 Journey cancelled → everyone with a pending request or a seat
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q3 := public.request_to_join(v_n1, 0, 1, 1, null);                 -- Neha asks again (pending)
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_q1 := public.request_to_join(v_n1, 0, 1, 1, null);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.respond_to_join_request(v_q1, true, null);           -- Aditi has a seat again
    perform public.cancel_ride(v_n1, 'Change of plans');
    execute 'reset role';
    select count(*) into v_n from public.notifications where ride_id = v_n1 and type = 'ride_cancelled' and user_id in (v_aditi, v_neha);
    select count(*) into v_m from public.notifications where ride_id = v_n1 and type = 'ride_cancelled' and user_id not in (v_aditi, v_neha);
    perform pg_temp.rec('110 Notify: journey cancelled → each passenger and requester once, nobody else', v_n = 2 and v_m = 0, format('%s affected, %s others', v_n, v_m));
  exception when others then
    perform pg_temp.rec('110 Notify: journey cancelled → each passenger and requester once, nobody else', false, sqlerrm);
  end;

  -- 111 Users only see their own notifications; visitors see none
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.notifications where user_id <> v_neha;
    select count(*) into v_m from public.notifications where ride_id = v_n1;
    execute 'reset role';
    begin
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      execute 'set local role anon';
      select count(*) into v_k from public.notifications;
      v_txt := format('visitor saw %s', v_k);
    exception when others then
      v_txt := 'visitor: ' || sqlerrm;
    end;
    execute 'reset role';
    perform pg_temp.rec('111 Notify: users read only their own notifications; visitors none', v_n = 0 and v_m >= 1 and v_txt ilike '%permission denied%', format('others visible %s, own on journey %s, %s', v_n, v_m, v_txt));
  exception when others then
    perform pg_temp.rec('111 Notify: users read only their own notifications; visitors none', false, sqlerrm);
  end;

  -- 112 Mark one as read: read_at set, unread count drops; someone else's id is ignored
  begin
    select id into v_q3 from public.notifications where ride_id = v_n1 and user_id = v_aditi and not is_read order by created_at limit 1;
    select id into v_q2 from public.notifications where ride_id = v_n1 and user_id = v_kunal and not is_read limit 1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_k from public.notifications where not is_read;
    v_n := public.mark_notifications_read(array[v_q3]);
    v_m := public.mark_notifications_read(array[v_q2]);                 -- Kunal's notification
    select count(*) into v_c from public.notifications where not is_read;
    execute 'reset role';
    select is_read and read_at is not null into v_bool from public.notifications where id = v_q3;
    select is_read into v_bool2 from public.notifications where id = v_q2;
    perform pg_temp.rec('112 Notify: mark one as read (own only; someone else''s is untouched)', v_n = 1 and v_m = 0 and v_c = v_k - 1 and v_bool and not v_bool2, format('marked %s own, %s other; unread %s → %s', v_n, v_m, v_k, v_c));
  exception when others then
    perform pg_temp.rec('112 Notify: mark one as read (own only; someone else''s is untouched)', false, sqlerrm);
  end;

  -- 113 Mark all as read
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    -- (only this test journey's notifications, so real sample notifications stay unread)
    perform public.mark_notifications_read(array(select id from public.notifications where ride_id = v_n1));
    select count(*) into v_n from public.notifications where ride_id = v_n1 and not is_read;
    execute 'reset role';
    perform pg_temp.rec('113 Notify: mark all as read leaves no unread notifications', v_n = 0, format('%s unread', v_n));
  exception when others then
    perform pg_temp.rec('113 Notify: mark all as read leaves no unread notifications', false, sqlerrm);
  end;

  -- 114 Notifications can't be created or edited directly
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      insert into public.notifications (user_id, type, title, body) values (v_kunal, 'system', 'Fake', 'Fake');
      v_txt := 'insert allowed';
    exception when others then
      v_txt := 'insert: ' || sqlerrm;
    end;
    begin
      update public.notifications set is_read = true where user_id = v_neha;
      v_txt := v_txt || ' | update allowed';
    exception when others then
      v_txt := v_txt || ' | update: ' || sqlerrm;
    end;
    execute 'reset role';
    perform pg_temp.rec('114 Notify: notifications can''t be created or changed directly', v_txt like 'insert: %permission denied%' and v_txt like '%update: %permission denied%', v_txt);
  exception when others then
    perform pg_temp.rec('114 Notify: notifications can''t be created or changed directly', false, sqlerrm);
  end;

  -- 115 History: a passenger still sees a cancelled journey they had a seat on, with their status
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select r.status::text || '/' || p.status::text || '/' || p.agreed_contribution_paise
      into v_txt
      from public.ride_participants p join public.rides r on r.id = p.ride_id
     where p.ride_id = v_n1 and p.passenger_id = v_aditi and p.join_request_id = v_q1;
    execute 'reset role';
    perform pg_temp.rec('115 History: passenger sees the cancelled journey, participation status and contribution', v_txt like 'cancelled/cancelled/%', coalesce(v_txt, 'not visible'));
  exception when others then
    perform pg_temp.rec('115 History: passenger sees the cancelled journey, participation status and contribution', false, sqlerrm);
  end;

  -- 116 History: the publisher sees their cancelled journey; another member can't see Aditi's participation
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select status::text into v_status from public.rides where id = v_n1;
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.ride_participants where passenger_id = v_aditi and not public.is_admin();
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    -- (journeys Neha publishes herself are excluded: a publisher may see their own passengers)
    select count(*) into v_m from public.ride_participants where passenger_id = v_aditi and not public.is_ride_publisher(ride_id);
    execute 'reset role';
    perform pg_temp.rec('116 History: publisher sees own cancelled journey; others can''t see someone''s participation', v_status = 'cancelled' and v_m = 0, format('publisher sees %s; Neha sees %s of Aditi''s seats', v_status, v_m));
  exception when others then
    perform pg_temp.rec('116 History: publisher sees own cancelled journey; others can''t see someone''s participation', false, sqlerrm);
  end;

  -- 117 History updates on completion: the passenger's journey shows as completed with their share
  begin
    insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                              total_distance_km, estimated_total_cost_paise, description)
    values (v_kunal, 'Pune', 'Satara', (now() at time zone 'Asia/Kolkata')::date - 2, '09:00', 2, 2, 112, 100000, c_tag)
    returning id into v_n2;
    insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise)
    values (v_n2, v_neha, 0, 1, 1, 'accepted', 50000) returning id into v_q1;
    insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats, agreed_contribution_paise)
    values (v_n2, v_neha, v_q1, 0, 1, 1, 50000);
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.complete_ride(v_n2);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select r.status::text || '/' || p.status::text || '/' || p.agreed_contribution_paise into v_txt
      from public.ride_participants p join public.rides r on r.id = p.ride_id where p.ride_id = v_n2;
    select count(*) into v_n from public.notifications where ride_id = v_n2 and type = 'ride_completed';
    execute 'reset role';
    perform pg_temp.rec('117 History: completing a journey updates the passenger''s history and notifies them', v_txt = 'completed/confirmed/50000' and v_n = 1, format('%s, %s notification(s)', coalesce(v_txt, 'not visible'), v_n));
  exception when others then
    perform pg_temp.rec('117 History: completing a journey updates the passenger''s history and notifies them', false, sqlerrm);
  end;

  -- ===== Part 17: administrator dashboard and safety controls =====
  -- 118 A member is refused every administrator function
  v_n := 0;
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  begin execute 'set local role authenticated'; perform * from public.admin_stats(); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%administrators only%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform * from public.admin_recent_activity(5); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%administrators only%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform public.admin_set_user_status(v_neha, true, c_tag); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%administrators only%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform public.admin_remove_ride(gen_random_uuid(), c_tag); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%administrators only%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform public.admin_clear_ride_description(gen_random_uuid(), c_tag); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%administrators only%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform public.admin_clear_request_message(gen_random_uuid(), c_tag); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%administrators only%' then v_n := v_n + 1; end if; end;
  perform pg_temp.rec('118 Admin: a member is refused all 6 administrator functions', v_n = 6, format('%s of 6 refused', v_n));

  -- 119 A visitor (not signed in) can't call administrator functions or read the admin log
  begin
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    perform * from public.admin_stats();
    execute 'reset role';
    perform pg_temp.rec('119 Admin: a visitor can''t call administrator functions', false, 'was allowed');
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('119 Admin: a visitor can''t call administrator functions', sqlerrm ilike '%permission denied%', sqlerrm);
  end;

  -- 120 A member can't make themselves an administrator
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    update public.profiles set role = 'admin' where id = v_aditi;
    execute 'reset role';
    perform pg_temp.rec('120 Admin: a member can''t give themselves the administrator role', false, 'update was allowed');
  exception when others then
    execute 'reset role';
    select role::text into v_txt from public.profiles where id = v_aditi;
    perform pg_temp.rec('120 Admin: a member can''t give themselves the administrator role', sqlerrm ilike '%permission denied%' and v_txt = 'member', sqlerrm || ' / role still ' || v_txt);
  end;

  -- 121 A member can't change account status, directly or through the old Part 5 function
  v_n := 0;
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  begin execute 'set local role authenticated'; update public.profiles set status = 'suspended' where id = v_neha; execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%permission denied%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform public.admin_set_account_status(v_neha, 'suspended'); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%permission denied%' then v_n := v_n + 1; end if; end;
  select status::text into v_txt from public.profiles where id = v_neha;
  perform pg_temp.rec('121 Admin: a member can''t suspend accounts', v_n = 2 and v_txt = 'active', format('%s of 2 refused, Neha is %s', v_n, v_txt));

  -- 122 Only administrators can read the admin log; nobody can write to it directly
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.admin_actions;
    begin
      insert into public.admin_actions (admin_id, action, target_type, target_id, summary, reason)
      values (v_aditi, 'user_suspended', 'user', v_neha, 'fake', c_tag);
      v_bool := false;
    exception when others then v_bool := sqlerrm ilike '%permission denied%';
    end;
    execute 'reset role';
    perform pg_temp.rec('122 Admin: members can''t read or write the admin log', v_n = 0 and v_bool, format('member sees %s rows; insert refused: %s', v_n, v_bool));
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('122 Admin: members can''t read or write the admin log', false, sqlerrm);
  end;

  -- 123 The administrator's dashboard numbers match the tables
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select s.total_users, s.published_journeys + s.full_journeys + s.confirmed_journeys + s.completed_journeys + s.cancelled_journeys, s.pending_requests
      into v_n, v_m, v_k from public.admin_stats() s;
    select count(*) into v_c from public.admin_recent_activity(10);
    execute 'reset role';
    v_bool := v_n = (select count(*) from public.profiles)
          and v_m = (select count(*) from public.rides where status in ('open', 'full', 'confirmed', 'completed', 'cancelled'))
          and v_k = (select count(*) from public.join_requests where status = 'pending');
    perform pg_temp.rec('123 Admin: dashboard numbers match the database and the activity feed loads', v_bool and v_c between 1 and 10,
      format('%s users, %s journeys, %s pending, %s activity rows', v_n, v_m, v_k, v_c));
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('123 Admin: dashboard numbers match the database and the activity feed loads', false, sqlerrm);
  end;

  -- 124 Suspending a member hides their journeys from search; reactivating shows them again; both are logged
  begin
    insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                              total_distance_km, estimated_total_cost_paise, description)
    values (v_neha, 'Pune', 'Satara', v_date, '07:00', 2, 2, 112, 100000, c_tag) returning id into v_s1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.admin_set_user_status(v_neha, true, 'Test suspension ' || c_tag);
    execute 'reset role';
    select status::text into v_txt from public.profiles where id = v_neha;
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    select count(*) into v_n from public.rides where id = v_s1;
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.admin_set_user_status(v_neha, false, 'Test reactivation ' || c_tag);
    execute 'reset role';
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    select count(*) into v_m from public.rides where id = v_s1;
    execute 'reset role';
    select count(*) into v_k from public.admin_actions where target_id = v_neha and reason like '%' || c_tag;
    perform pg_temp.rec('124 Admin: suspending hides the member''s journeys, reactivating restores them, both logged',
      v_txt = 'suspended' and v_n = 0 and v_m = 1 and v_k = 2 and (select status from public.profiles where id = v_neha) = 'active',
      format('status %s, visible while suspended %s, after %s, %s log rows', v_txt, v_n, v_m, v_k));
  exception when others then
    execute 'reset role';
    update public.profiles set status = 'active' where id = v_neha;
    perform pg_temp.rec('124 Admin: suspending hides the member''s journeys, reactivating restores them, both logged', false, sqlerrm);
  end;

  -- 125 The administrator can't suspend themselves, and must give a reason
  v_n := 0;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  begin execute 'set local role authenticated'; perform public.admin_set_user_status(v_admin, true, 'Test ' || c_tag); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%own account%' then v_n := v_n + 1; end if; end;
  begin execute 'set local role authenticated'; perform public.admin_set_user_status(v_kunal, true, ' '); execute 'reset role';
  exception when others then execute 'reset role'; if sqlerrm ilike '%reason%' then v_n := v_n + 1; end if; end;
  perform pg_temp.rec('125 Admin: can''t suspend own account; a reason is required', v_n = 2 and (select status from public.profiles where id = v_kunal) = 'active', format('%s of 2 refused', v_n));

  -- 126 Removing a journey cancels it, releases requests, notifies people and is logged
  begin
    insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise, message)
    values (v_s1, v_aditi, 0, 1, 1, 'pending', 50000, 'Rude test message') returning id into v_q1;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.admin_clear_request_message(v_q1, 'Inappropriate ' || c_tag);
    perform public.admin_remove_ride(v_s1, 'Fake listing ' || c_tag);
    execute 'reset role';
    select r.status::text || '/' || q.status::text || '/' || q.message into v_txt
      from public.rides r join public.join_requests q on q.ride_id = r.id where r.id = v_s1;
    select count(*) into v_n from public.notifications where ride_id = v_s1 and title = 'Journey removed';
    select count(*) into v_m from public.admin_actions where target_id in (v_s1, v_q1);
    perform pg_temp.rec('126 Admin: moderating a message and removing a journey work, notify and are logged',
      v_txt = 'cancelled/cancelled/[Removed by an administrator]' and v_n = 2 and v_m = 2,
      format('%s, %s notifications, %s log rows', v_txt, v_n, v_m));
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('126 Admin: moderating a message and removing a journey work, notify and are logged', false, sqlerrm);
  end;

  -- 127 Clearing a journey description; a removed journey can't be removed twice
  begin
    insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                              total_distance_km, estimated_total_cost_paise, description)
    values (v_kunal, 'Pune', 'Wai', v_date, '06:00', 2, 2, 90, 90000, c_tag) returning id into v_s2;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.admin_clear_ride_description(v_s2, 'Spam ' || c_tag);
    begin
      perform public.admin_remove_ride(v_s1, 'Again ' || c_tag);
      v_bool := false;
    exception when others then v_bool := sqlerrm ilike '%only a published%';
    end;
    execute 'reset role';
    select description into v_txt from public.rides where id = v_s2;
    delete from public.notifications where ride_id = v_s2;
    delete from public.rides where id = v_s2;
    perform pg_temp.rec('127 Admin: clearing a description works; removing twice is refused', v_txt = '[Removed by an administrator]' and v_bool, format('%s; second removal refused: %s', v_txt, v_bool));
  exception when others then
    execute 'reset role';
    delete from public.rides where id = v_s2;
    perform pg_temp.rec('127 Admin: clearing a description works; removing twice is refused', false, sqlerrm);
  end;
  delete from public.admin_actions where reason like '%' || c_tag;

  -- ===== Part 19: audit =====
  -- 128 Hidden journeys: a visitor gets no seats, estimate or cost split for a cancelled journey
  begin
    insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                              total_distance_km, estimated_total_cost_paise, description)
    values (v_kunal, 'Pune', 'Satara', v_date, '05:30', 2, 2, 112, 100000, c_tag) returning id into v_s3;
    insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                              total_distance_km, estimated_total_cost_paise, description)
    values (v_kunal, 'Pune', 'Wai', v_date, '05:45', 2, 2, 90, 90000, c_tag) returning id into v_s4;
    update public.rides set status = 'cancelled', cancel_reason = 'Audit test' where id = v_s4;
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    select count(*) into v_n from public.ride_segment_seats(v_s3);
    select count(*) into v_m from public.ride_segment_seats(v_s4);
    select count(*) into v_k from public.ride_cost_split(v_s4);
    select count(*) into v_c from public.ride_seat_summary(v_s4);
    begin
      perform public.estimate_contribution(v_s4, 0, 1, 1);
      v_bool := false;
    exception when others then v_bool := sqlerrm ilike '%not found%';
    end;
    execute 'reset role';
    perform pg_temp.rec('128 Audit: visitors get nothing for a cancelled journey (seats, split, summary, estimate) but see open ones',
      v_n = 1 and v_m = 0 and v_k = 0 and v_c = 0 and v_bool, format('open %s stretch, cancelled: %s/%s/%s, estimate refused %s', v_n, v_m, v_k, v_c, v_bool));
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('128 Audit: visitors get nothing for a cancelled journey (seats, split, summary, estimate) but see open ones', false, sqlerrm);
  end;

  -- 129 The publisher (and admin) still see their own cancelled journey
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.ride_segment_seats(v_s4);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_m from public.ride_cost_split(v_s4);
    execute 'reset role';
    perform pg_temp.rec('129 Audit: publisher and admin still see a cancelled journey''s seats and split', v_n = 1 and v_m = 1, format('publisher %s, admin %s', v_n, v_m));
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('129 Audit: publisher and admin still see a cancelled journey''s seats and split', false, sqlerrm);
  end;

  -- 130 Trigger functions can't be called directly
  begin
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    perform public.set_updated_at();
    execute 'reset role';
    perform pg_temp.rec('130 Audit: visitors can''t execute trigger functions', false, 'was allowed');
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('130 Audit: visitors can''t execute trigger functions', sqlerrm ilike '%permission denied%', sqlerrm);
  end;

  -- 131 Personal data: members can't read other members' email or mobile; the public view has no contact details
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.profiles where id <> v_aditi;
    select count(*) into v_m from public.notifications where user_id <> v_aditi;
    execute 'reset role';
    select count(*) into v_k from information_schema.columns
     where table_schema = 'public' and table_name = 'public_profiles' and column_name in ('email', 'mobile', 'full_name');
    perform pg_temp.rec('131 Audit: no access to other members'' profiles or notifications; public view has no contact details',
      v_n = 0 and v_m = 0 and v_k = 0, format('other profiles %s, other notifications %s, contact columns in view %s', v_n, v_m, v_k));
  exception when others then
    execute 'reset role';
    perform pg_temp.rec('131 Audit: no access to other members'' profiles or notifications; public view has no contact details', false, sqlerrm);
  end;

  -- 132 Constraints and foreign keys hold even for direct inserts (bypassing the app)
  v_n := 0;
  begin insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, estimated_contribution_paise)
        values (v_s3, v_aditi, 0, 1, 5, 100); exception when check_violation then v_n := v_n + 1; end;
  begin insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, estimated_contribution_paise)
        values (v_s3, v_aditi, 1, 1, 1, 100); exception when check_violation then v_n := v_n + 1; end;
  begin insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, estimated_contribution_paise)
        values (gen_random_uuid(), v_aditi, 0, 1, 1, 100); exception when foreign_key_violation then v_n := v_n + 1; end;
  begin insert into public.rides (publisher_id, origin, destination, departure_date, departure_time, total_seats, available_seats,
                                   total_distance_km, estimated_total_cost_paise, description)
        values (v_kunal, 'Pune', 'Satara', v_date, '05:30', 9, 9, 112, 100000, c_tag); exception when check_violation then v_n := v_n + 1; end;
  begin insert into public.notifications (user_id, type, title, body) values (gen_random_uuid(), 'system', 'x', 'y');
        exception when foreign_key_violation then v_n := v_n + 1; end;
  perform pg_temp.rec('132 Audit: check constraints and foreign keys reject bad rows (5 seats, pickup = drop-off, unknown journey, 9 seats, unknown user)',
    v_n = 5, format('%s of 5 rejected', v_n));

  -- Clean up
  perform set_config('request.jwt.claims', '', true);
  delete from public.notifications where ride_id in (select id from public.rides where description in (c_tag, 'Updated by test'));
  delete from public.rides where description in (c_tag, 'Updated by test');
end;
$$;

-- Part 22: auto-expiry, ride OTP, ratings and refunds (tests 134-148)
do $$
declare
  v_aditi uuid; v_kunal uuid; v_neha uuid;
  v_date  date := (now() at time zone 'Asia/Kolkata')::date + 6;
  v_ride uuid; v_old uuid; v_req uuid; v_req2 uuid; v_part uuid; v_code text; v_wrong text;
  v_ok boolean; v_n int; v_m int; v_txt text; v_avg numeric; v_pay uuid;
  c_tag constant text := '__rideh4_test22__';
begin
  delete from public.notifications where ride_id in (select id from public.rides where description = c_tag);
  delete from public.rides where description = c_tag;
  select id into v_aditi from public.profiles where email = 'aditi@rideh4.example';
  select id into v_kunal from public.profiles where email = 'kunal@rideh4.example';
  select id into v_neha  from public.profiles where email = 'neha@rideh4.example';

  -- Set up: Kunal publishes, Aditi is accepted, Neha's request stays pending
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_ride := public.publish_ride('Pune', 'Satara', v_date, '09:00', 'car', 3, 112, 112000, c_tag, '[]'::jsonb);
  v_old  := public.publish_ride('Pune', 'Satara', v_date, '10:00', 'car', 3, 112, 112000, c_tag, '[]'::jsonb);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_req := public.request_to_join(v_ride, 0, 1, 1, null);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_req2 := public.request_to_join(v_old, 0, 1, 1, null);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.respond_to_join_request(v_req, true, null);
  execute 'reset role';
  select id into v_part from public.ride_participants where join_request_id = v_req;

  -- 134 A boarding code is created for the new passenger
  select code into v_code from public.ride_boarding where participant_id = v_part;
  perform pg_temp.rec('134 OTP: a 4-digit boarding code is created when a request is accepted', v_code ~ '^[0-9]{4}$', v_code);

  -- 135 Passenger sees their own code; the driver can't read codes directly or through the status function
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select code into v_txt from public.my_boarding_code(v_ride);
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.ride_boarding_status(v_ride);
    begin
      select count(*) into v_m from public.ride_boarding;
      v_m := -1;
    exception when insufficient_privilege then v_m := 0;
    end;
    execute 'reset role';
    perform pg_temp.rec('135 OTP: passenger sees own code; driver sees status only, never the table', v_txt = v_code and v_n = 1 and v_m = 0,
      format('passenger code ok %s, status rows %s, direct read %s', v_txt = v_code, v_n, case when v_m = 0 then 'blocked' else 'allowed' end));
  exception when others then execute 'reset role'; perform pg_temp.rec('135 OTP: passenger sees own code; driver sees status only, never the table', false, sqlerrm);
  end;

  -- 136 Another member can't see Aditi's code or check codes
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.my_boarding_code(v_ride);
    select count(*) into v_m from public.ride_boarding_status(v_ride);
    begin
      perform public.verify_boarding_code(v_part, v_code);
      v_ok := false;
    exception when others then v_ok := true;
    end;
    execute 'reset role';
    perform pg_temp.rec('136 OTP: other members can''t see or check codes', v_n = 0 and v_m = 0 and v_ok, format('code rows %s, status rows %s, verify refused %s', v_n, v_m, v_ok));
  exception when others then execute 'reset role'; perform pg_temp.rec('136 OTP: other members can''t see or check codes', false, sqlerrm);
  end;

  -- 137 Wrong code is refused and counted; right code boards the passenger and notifies them
  begin
    v_wrong := lpad(((v_code::int + 1) % 10000)::text, 4, '0');
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_ok := public.verify_boarding_code(v_part, v_wrong);
    execute 'reset role';
    select failed_attempts into v_n from public.ride_boarding where participant_id = v_part;
    execute 'set local role authenticated';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    v_ok := (not v_ok) and public.verify_boarding_code(v_part, v_code);
    execute 'reset role';
    select count(*) into v_m from public.notifications where user_id = v_aditi and ride_id = v_ride and type = 'boarded';
    perform pg_temp.rec('137 OTP: wrong code refused and counted, right code boards and notifies', v_ok and v_n = 1 and v_m = 1,
      format('ok %s, failed attempts %s, notifications %s', v_ok, v_n, v_m));
  exception when others then execute 'reset role'; perform pg_temp.rec('137 OTP: wrong code refused and counted, right code boards and notifies', false, sqlerrm);
  end;

  -- 138 Five wrong codes lock checking
  begin
    update public.ride_boarding set boarded_at = null, failed_attempts = 5 where participant_id = v_part;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.verify_boarding_code(v_part, v_code);
      v_ok := false;
    exception when others then v_ok := sqlerrm like 'Too many wrong codes%';
    end;
    execute 'reset role';
    update public.ride_boarding set failed_attempts = 0 where participant_id = v_part;
    perform pg_temp.rec('138 OTP: after 5 wrong codes, checking is locked', v_ok, null);
  exception when others then execute 'reset role'; perform pg_temp.rec('138 OTP: after 5 wrong codes, checking is locked', false, sqlerrm);
  end;

  -- 139 Ratings are refused before the journey is completed
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.rate_member(v_ride, v_kunal, 5, 'Too early');
      v_ok := false;
    exception when others then v_ok := sqlerrm like '%only after the journey is marked completed%';
    end;
    execute 'reset role';
    perform pg_temp.rec('139 Ratings: refused before the journey is completed', v_ok, null);
  exception when others then execute 'reset role'; perform pg_temp.rec('139 Ratings: refused before the journey is completed', false, sqlerrm);
  end;

  -- Move both test journeys into the past (direct update, as the data owner)
  update public.rides set departure_date = (now() at time zone 'Asia/Kolkata')::date - 2 where id in (v_ride, v_old);

  -- 140 Expiry: departed journey left open expires, pending request expires, both people notified
  begin
    v_n := public.expire_stale_journeys();
    select status::text into v_txt from public.rides where id = v_old;
    select count(*) into v_m from public.join_requests where id = v_req2 and status = 'expired';
    select count(*) + v_m * 10 into v_m from public.notifications
     where ride_id = v_old and type in ('ride_expired', 'request_expired');
    perform pg_temp.rec('140 Expiry: old journey and its pending request expire, publisher and passenger notified',
      v_txt = 'expired' and v_m = 12, format('journey %s, request expired + notifications code %s, rows changed %s', v_txt, v_m, v_n));
  exception when others then perform pg_temp.rec('140 Expiry: old journey and its pending request expire, publisher and passenger notified', false, sqlerrm);
  end;

  -- 141 Expiry is safe to run again and members can't expire someone else's future journey by calling it
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    v_n := public.expire_stale_journeys();
    execute 'reset role';
    select count(*) into v_m from public.rides where status = 'expired'
      and (departure_date + departure_time) + interval '24 hours' > (now() at time zone 'Asia/Kolkata');
    perform pg_temp.rec('141 Expiry: running it again changes nothing new and never expires future journeys', v_m = 0,
      format('future journeys expired: %s', v_m));
  exception when others then execute 'reset role'; perform pg_temp.rec('141 Expiry: running it again changes nothing new and never expires future journeys', false, sqlerrm);
  end;

  -- 142 An expired journey can still be marked completed by its publisher; the live location is cleared
  begin
    update public.rides set status = 'expired' where id = v_ride;
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.complete_ride(v_ride);
    execute 'reset role';
    select status::text into v_txt from public.rides where id = v_ride;
    perform pg_temp.rec('142 Expiry: an expired journey can still be marked completed', v_txt = 'completed', v_txt);
  exception when others then execute 'reset role'; perform pg_temp.rec('142 Expiry: an expired journey can still be marked completed', false, sqlerrm);
  end;

  -- 143 Codes are hidden once the journey is over
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into v_n from public.my_boarding_code(v_ride);
    execute 'reset role';
    perform pg_temp.rec('143 OTP: the code is no longer shown after the journey is completed', v_n = 0, null);
  exception when others then execute 'reset role'; perform pg_temp.rec('143 OTP: the code is no longer shown after the journey is completed', false, sqlerrm);
  end;

  -- 144 Passenger rates the driver; driver rates the passenger; summary updates; ratee notified once
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.rate_member(v_ride, v_kunal, 4, 'Smooth drive');
    perform public.rate_member(v_ride, v_kunal, 5, 'Smooth drive, on time');   -- rating again updates it
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('sub', v_kunal, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.rate_member(v_ride, v_aditi, 5, null);
    execute 'reset role';
    select count(*) into v_n from public.ride_ratings where ride_id = v_ride;
    select stars into v_m from public.ride_ratings where ride_id = v_ride and rater_id = v_aditi;
    select count(*) into v_txt from public.notifications where ride_id = v_ride and type = 'rating_received';
    perform pg_temp.rec('144 Ratings: both sides rate, re-rating updates, one notification each', v_n = 2 and v_m = 5 and v_txt = '2',
      format('ratings %s, Aditi''s stars %s, notifications %s', v_n, v_m, v_txt));
  exception when others then execute 'reset role'; perform pg_temp.rec('144 Ratings: both sides rate, re-rating updates, one notification each', false, sqlerrm);
  end;

  -- 145 Ratings rules: no self-rating, no rating people who weren't on the journey, 1-5 stars only
  v_n := 0;
  perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.rate_member(v_ride, v_aditi, 5, null); exception when others then v_n := v_n + 1; end;
  begin perform public.rate_member(v_ride, v_neha, 5, null); exception when others then v_n := v_n + 1; end;
  begin perform public.rate_member(v_ride, v_kunal, 6, null); exception when others then v_n := v_n + 1; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_neha, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.rate_member(v_ride, v_kunal, 1, null); exception when others then v_n := v_n + 1; end;
  begin insert into public.ride_ratings (ride_id, rater_id, ratee_id, stars) values (v_ride, v_neha, v_kunal, 1);
  exception when others then v_n := v_n + 1; end;
  execute 'reset role';
  perform pg_temp.rec('145 Ratings: self, outsiders, 6 stars and direct inserts are refused', v_n = 5, format('%s of 5 refused', v_n));

  -- 146 Visitors see the average, not the reviews table
  begin
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
    select average, ratings into v_avg, v_n from public.member_rating_summary(v_kunal);
    begin
      select count(*) into v_m from public.ride_ratings;
      v_m := -1;
    exception when insufficient_privilege then v_m := 0;
    end;
    execute 'reset role';
    perform pg_temp.rec('146 Ratings: visitors see the average only', v_avg is not null and v_n >= 1 and v_m = 0,
      format('average %s from %s, table read %s', v_avg, v_n, case when v_m = 0 then 'blocked' else 'allowed' end));
  exception when others then execute 'reset role'; perform pg_temp.rec('146 Ratings: visitors see the average only', false, sqlerrm);
  end;

  -- 147 Refunds: only the server (service role) can record them; members can't
  begin
    insert into public.payments (participant_id, ride_id, passenger_id, publisher_id, amount_paise, order_id, payment_id, status, paid_at)
    values (v_part, v_ride, v_aditi, v_kunal, 56000, 'order_test22_' || substr(md5(random()::text), 1, 8), 'pay_test22_' || substr(md5(random()::text), 1, 8), 'paid', now())
    returning id into v_pay;
    perform set_config('request.jwt.claims', json_build_object('sub', v_aditi, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin
      perform public.record_payment_refunded(v_pay, 'rfnd_fake');
      v_ok := false;
    exception when insufficient_privilege then v_ok := true;
    end;
    execute 'reset role';
    execute 'set local role service_role';
    perform public.record_payment_refunded(v_pay, 'rfnd_test22');
    execute 'reset role';
    select status into v_txt from public.payments where id = v_pay;
    select count(*) into v_n from public.notifications where user_id = v_aditi and ride_id = v_ride and type = 'payment_refunded';
    perform pg_temp.rec('147 Refunds: members can''t record refunds; the server can, and the passenger is notified',
      v_ok and v_txt = 'refunded' and v_n = 1, format('member refused %s, status %s, notifications %s', v_ok, v_txt, v_n));
  exception when others then execute 'reset role'; perform pg_temp.rec('147 Refunds: members can''t record refunds; the server can, and the passenger is notified', false, sqlerrm);
  end;

  -- Clean up
  perform set_config('request.jwt.claims', '', true);
  delete from public.notifications where ride_id in (select id from public.rides where description = c_tag);
  delete from public.rides where description = c_tag;
end;
$$;

select test, passed, detail from rideh4_test_results order by n;
