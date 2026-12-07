#!/usr/bin/env bash
# RideH4 · Part 13 · Simultaneous seat requests (real parallel database sessions)
#
# Opens several PostgreSQL sessions at the same moment and makes them compete for the same seats,
# then checks that the database never gives out more seats than exist.
#
# Needs: psql, a PostgreSQL database with all RideH4 migrations and the sample accounts.
# Connection: standard PG* variables (PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD).
# Default: the local test database used during development (socket /tmp/pgsock, user postgres).
# Not for the live Supabase project: use `npm run test:seats` there (same scenarios over the API).
#
# Usage: bash supabase/tests/concurrency_test.sh [rounds]   (default 10 rounds per scenario)

set -u
export PGHOST="${PGHOST:-/tmp/pgsock}" PGUSER="${PGUSER:-postgres}" PGDATABASE="${PGDATABASE:-postgres}"
ROUNDS="${1:-10}"
TAG="__rideh4_test__"
PASS=0; FAIL=0

q() { psql -X -q -A -t -v ON_ERROR_STOP=1 -c "$1"; }
uid() { q "select id from public.profiles where email = '$1@rideh4.example'"; }

KUNAL=$(uid kunal); ADITI=$(uid aditi); NEHA=$(uid neha); ADMIN=$(uid admin)
[ -n "$KUNAL" ] && [ -n "$ADITI" ] && [ -n "$NEHA" ] && [ -n "$ADMIN" ] || { echo "Sample accounts missing"; exit 1; }
PASSENGERS=("$ADITI" "$NEHA" "$ADMIN")

as_user() { # as_user <uuid> <sql>  → runs sql as that logged-in member
  q "set role authenticated; select set_config('request.jwt.claims', json_build_object('sub', '$1', 'role', 'authenticated')::text, false); $2"
}
cleanup() {
  q "delete from public.notifications where ride_id in (select id from public.rides where description = '$TAG');
     delete from public.rides where description = '$TAG';" >/dev/null
}
publish() { # publish <seats> <day offset>  → ride id
  as_user "$KUNAL" "select public.publish_ride('Pune', 'Satara', (now() at time zone 'Asia/Kolkata')::date + $2, '08:00', 'car', $1, 112, 112000, '$TAG', '[]');" | tail -1
}
request() { # request <passenger> <ride> <seats>  → request id
  as_user "$1" "select public.request_to_join('$2', 0, 1, $3, null);" | tail -1
}
# Run each SQL statement given on stdin in its own session, all starting at the same instant.
race() {
  local start; start=$(q "select (clock_timestamp() + interval '1.5 seconds')::text")
  local dir; dir=$(mktemp -d); local i=0
  while IFS='|' read -r who sql; do
    i=$((i + 1))
    ( as_user "$who" "select pg_sleep(greatest(0, extract(epoch from ('$start'::timestamptz - clock_timestamp())))); $sql" \
        >/dev/null 2>"$dir/$i.err" && echo ok >"$dir/$i.res" || echo err >"$dir/$i.res" ) &
  done
  wait
  OK=$(cat "$dir"/*.res | grep -c '^ok$'); ERRS=$(grep -h 'ERROR' "$dir"/*.err | sed 's/^.*ERROR: *//' | sort | uniq -c | tr -s ' ' | paste -sd ';' -)
  rm -rf "$dir"
}
check() { # check <name> <condition result 0/1> <detail>
  if [ "$2" = "1" ]; then PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); echo "  FAIL $1: $3"; fi
}

cleanup
echo "RideH4 simultaneous seat tests: $ROUNDS rounds per scenario"

for r in $(seq 1 "$ROUNDS"); do
  # A. Last seat: capacity 1, three passengers waiting, the publisher accepts all three at once
  RIDE=$(publish 1 20)
  race < <( for p in "${PASSENGERS[@]}"; do echo "$KUNAL|select public.respond_to_join_request('$(request "$p" "$RIDE" 1)', true, null);"; done; )
  BOOKED=$(q "select coalesce(max(booked),0) from public.ride_segment_seats('$RIDE')")
  AVAIL=$(q "select available_seats || ' ' || status from public.rides where id = '$RIDE'")
  check "A last seat (round $r)" "$([ "$OK" = 1 ] && [ "$BOOKED" = 1 ] && [ "$AVAIL" = "0 full" ] && echo 1)" "accepted $OK, booked $BOOKED, $AVAIL, errors: $ERRS"
  [ "$r" = 1 ] && echo "  A. capacity 1, 3 accepts at once → accepted $OK, booked $BOOKED, now '$AVAIL'. Others: $ERRS"

  # B. Same request accepted 8 times at once: counted once
  RIDE=$(publish 3 21); REQ=$(request "$ADITI" "$RIDE" 1)
  race < <( for i in $(seq 1 8); do echo "$KUNAL|select public.respond_to_join_request('$REQ', true, null);"; done; )
  ROWS=$(q "select count(*) from public.ride_participants where join_request_id = '$REQ'")
  AVAIL=$(q "select available_seats from public.rides where id = '$RIDE'")
  check "B duplicate accept (round $r)" "$([ "$OK" = 1 ] && [ "$ROWS" = 1 ] && [ "$AVAIL" = 2 ] && echo 1)" "accepted $OK, rows $ROWS, available $AVAIL"
  [ "$r" = 1 ] && echo "  B. one request accepted 8× at once → $OK succeeded, $ROWS seat row, available 3 → $AVAIL. Others: $ERRS"

  # C. Capacity 2, three 1-seat requests accepted at once: exactly 2 seats given
  RIDE=$(publish 2 22)
  race < <( for p in "${PASSENGERS[@]}"; do echo "$KUNAL|select public.respond_to_join_request('$(request "$p" "$RIDE" 1)', true, null);"; done; )
  BOOKED=$(q "select coalesce(max(booked),0) from public.ride_segment_seats('$RIDE')")
  check "C capacity 2 (round $r)" "$([ "$OK" = 2 ] && [ "$BOOKED" = 2 ] && echo 1)" "accepted $OK, booked $BOOKED"
  [ "$r" = 1 ] && echo "  C. capacity 2, 3 accepts at once → accepted $OK, booked $BOOKED"

  # D. Capacity 3: 2-seat and 2-seat requests at once: only one fits
  RIDE=$(publish 3 23)
  race < <( echo "$KUNAL|select public.respond_to_join_request('$(request "$ADITI" "$RIDE" 2)', true, null);"
    echo "$KUNAL|select public.respond_to_join_request('$(request "$NEHA" "$RIDE" 2)', true, null);"; )
  BOOKED=$(q "select coalesce(max(booked),0) from public.ride_segment_seats('$RIDE')")
  check "D capacity 3, 2+2 (round $r)" "$([ "$OK" = 1 ] && [ "$BOOKED" = 2 ] && echo 1)" "accepted $OK, booked $BOOKED"
  [ "$r" = 1 ] && echo "  D. capacity 3, two 2-seat accepts at once → accepted $OK, booked $BOOKED of 3"

  # E. Same passenger sends 6 requests at once: one request kept
  RIDE=$(publish 3 24)
  race < <( for i in $(seq 1 6); do echo "$NEHA|select public.request_to_join('$RIDE', 0, 1, 1, null);"; done; )
  ACTIVE=$(q "select count(*) from public.join_requests where ride_id = '$RIDE' and status = 'pending'")
  check "E duplicate requests (round $r)" "$([ "$ACTIVE" = 1 ] && echo 1)" "sent $OK, pending $ACTIVE"
  [ "$r" = 1 ] && echo "  E. one passenger, 6 requests at once → $OK stored, $ACTIVE pending"

  # F. Safety net: 3 direct inserts (no function, no app) race for 1 seat: the trigger lets one in
  RIDE=$(publish 1 25)
  race < <( for p in "${PASSENGERS[@]}"; do
      R=$(q "insert into public.join_requests (ride_id, passenger_id, pickup_index, dropoff_index, seats_requested, status, estimated_contribution_paise) values ('$RIDE', '$p', 0, 1, 1, 'accepted', 0) returning id")
      echo "$KUNAL|reset role; insert into public.ride_participants (ride_id, passenger_id, join_request_id, pickup_index, dropoff_index, seats, agreed_contribution_paise) values ('$RIDE', '$p', '$R', 0, 1, 1, 0);"
    done; )
  BOOKED=$(q "select coalesce(max(booked),0) from public.ride_segment_seats('$RIDE')")
  AVAIL=$(q "select available_seats from public.rides where id = '$RIDE'")
  check "F direct inserts (round $r)" "$([ "$OK" = 1 ] && [ "$BOOKED" = 1 ] && [ "$AVAIL" = 0 ] && echo 1)" "inserted $OK, booked $BOOKED, available $AVAIL"
  [ "$r" = 1 ] && echo "  F. 3 direct database inserts for 1 seat at once → $OK inserted, booked $BOOKED, available $AVAIL"

  cleanup
done

echo "Result: $PASS passed, $FAIL failed ($((ROUNDS * 6)) checks)"
[ "$FAIL" = 0 ]
