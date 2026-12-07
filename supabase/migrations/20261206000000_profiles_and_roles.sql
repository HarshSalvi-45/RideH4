-- RideH4 · Part 5 · Profiles, roles and account status
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
--
-- Security model
-- * Passwords live only in Supabase Auth (auth.users), hashed by Supabase. Never in this table.
-- * One account per person. Every account is a "member" who can both publish and find rides;
--   publisher/passenger is decided by the action, not by the account.
-- * "admin" can never be chosen at sign-up: the trigger ignores any role sent from the browser.
--   Administrators are promoted only from the Supabase dashboard or the seed script (service role).
-- * Row Level Security: users read only their own profile; admins read all.
--   Users may change only their name and mobile; role and status are not updatable by them.

-- 1. Types -------------------------------------------------------------------
create type public.account_role as enum ('member', 'admin');
create type public.account_status as enum ('active', 'suspended');

-- 2. Table -------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 80),
  email       text not null,
  mobile      text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  role        public.account_role   not null default 'member',
  status      public.account_status not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index profiles_email_lower_key on public.profiles (lower(email));

comment on table public.profiles is 'One row per RideH4 account. Created automatically when a user signs up.';
comment on column public.profiles.role is 'member = can publish and find rides; admin = administrator. Never set from the browser.';

-- 3. Helper: is the current user an active administrator? ---------------------
-- security definer so it can read profiles without triggering the RLS policies below.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and status = 'active'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 4. Create a profile for every new auth user -----------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Keep the profile email in step with the auth email -----------------------
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- 6. updated_at ------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 7. Table privileges ------------------------------------------------------------
-- Start from nothing, then allow exactly what the app needs.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, mobile) on public.profiles to authenticated;   -- not role, status or email
-- Server-only key (seed script, admin tasks). Never available in the browser.
grant all on public.profiles to service_role;

-- 8. Row Level Security ---------------------------------------------------------
alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Admins can read all profiles"
  on public.profiles for select to authenticated
  using (public.is_admin());

create policy "Users can update their own name and mobile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No insert or delete policies: profiles are created by the trigger and removed with the auth user.

-- 9. Admin action: suspend or reactivate an account ------------------------------
create or replace function public.admin_set_account_status(target uuid, new_status public.account_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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

revoke execute on function public.admin_set_account_status(uuid, public.account_status) from public, anon;
grant execute on function public.admin_set_account_status(uuid, public.account_status) to authenticated;

-- To make an existing account an administrator (run here in the SQL Editor, never from the app):
--   update public.profiles set role = 'admin' where lower(email) = lower('person@example.com');
