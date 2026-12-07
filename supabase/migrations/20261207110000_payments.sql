-- Part 21: online payment of a passenger's share, using Razorpay in TEST MODE.
-- Test mode moves no real money. Payment records are written only by the server
-- (service role, after it has checked Razorpay's signature); members can only read
-- their own payments, and publishers the payments for their journeys.

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'request_received', 'request_accepted', 'request_rejected', 'request_withdrawn',
  'participant_cancelled', 'ride_cancelled', 'ride_updated', 'ride_confirmed', 'ride_reopened',
  'ride_completed', 'system', 'live_location', 'payment_received'));

create table if not exists public.payments (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references public.ride_participants (id) on delete cascade,
  ride_id         uuid not null references public.rides (id) on delete cascade,
  passenger_id    uuid not null references public.profiles (id) on delete cascade,
  publisher_id    uuid not null references public.profiles (id) on delete cascade,
  amount_paise    integer not null check (amount_paise between 100 and 5000000),
  currency        text not null default 'INR' check (currency = 'INR'),
  provider        text not null default 'razorpay_test' check (provider in ('razorpay_test')),
  order_id        text not null unique check (char_length(order_id) between 1 and 64),
  payment_id      text unique check (payment_id is null or char_length(payment_id) between 1 and 64),
  status          text not null default 'created' check (status in ('created', 'paid')),
  created_at      timestamptz not null default now(),
  paid_at         timestamptz,
  constraint payments_paid_has_id check ((status = 'paid') = (payment_id is not null and paid_at is not null))
);
create unique index if not exists payments_one_paid_per_participant on public.payments (participant_id) where status = 'paid';
create index if not exists payments_ride_idx on public.payments (ride_id);
create index if not exists payments_passenger_idx on public.payments (passenger_id);

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

drop policy if exists payments_read on public.payments;
create policy payments_read on public.payments for select to authenticated
  using (passenger_id = (select auth.uid()) or publisher_id = (select auth.uid()) or public.is_admin());

-- Server only: record a new Razorpay order for a confirmed passenger's share.
create or replace function public.record_payment_order(p_participant uuid, p_passenger uuid, p_order text, p_amount integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_part public.ride_participants;
  v_ride public.rides;
  v_id uuid;
begin
  select * into v_part from public.ride_participants where id = p_participant for update;
  if not found or v_part.passenger_id <> p_passenger or v_part.status <> 'confirmed' then
    raise exception 'Only a confirmed passenger can pay for this journey.';
  end if;
  select * into v_ride from public.rides where id = v_part.ride_id;
  if v_ride.status = 'cancelled' then
    raise exception 'This journey was cancelled.';
  end if;
  if p_amount <> v_part.agreed_contribution_paise then
    raise exception 'The amount does not match your agreed share.';
  end if;
  if exists (select 1 from public.payments where participant_id = p_participant and status = 'paid') then
    raise exception 'You have already paid your share.';
  end if;
  insert into public.payments (participant_id, ride_id, passenger_id, publisher_id, amount_paise, order_id)
  values (p_participant, v_part.ride_id, v_part.passenger_id, v_ride.publisher_id, p_amount, p_order)
  returning id into v_id;
  return v_id;
end;
$$;

-- Server only: mark an order paid after the server verified Razorpay's signature.
create or replace function public.record_payment_paid(p_order text, p_passenger uuid, p_payment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_ride public.rides;
begin
  select * into v_pay from public.payments where order_id = p_order for update;
  if not found or v_pay.passenger_id <> p_passenger then
    raise exception 'Payment not found.';
  end if;
  if v_pay.status = 'paid' then
    return;
  end if;
  update public.payments set status = 'paid', payment_id = p_payment, paid_at = now() where id = v_pay.id;
  select * into v_ride from public.rides where id = v_pay.ride_id;
  perform public._notify(v_pay.publisher_id, 'payment_received', 'Payment received (test mode)',
    public._display_name(v_pay.passenger_id) || ' paid ' || public._format_inr(v_pay.amount_paise)
      || ' for the journey to ' || v_ride.destination || '. Razorpay test mode: no real money.',
    '/rides/' || v_pay.ride_id, v_pay.ride_id);
end;
$$;

revoke execute on function public.record_payment_order(uuid, uuid, text, integer) from public, anon, authenticated;
revoke execute on function public.record_payment_paid(text, uuid, text) from public, anon, authenticated;
grant execute on function public.record_payment_order(uuid, uuid, text, integer) to service_role;
grant execute on function public.record_payment_paid(text, uuid, text) to service_role;
grant select, insert, update on public.payments to service_role;
