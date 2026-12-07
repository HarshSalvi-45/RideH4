# RideH4 — User Authentication

**Document:** Part 5: User authentication
**Version:** 1.0
**Date:** 6 December 2026

---

## 1. What was built

| Feature | Where |
|---|---|
| Registration (name, email, optional mobile, password, confirm, terms) | `/register` |
| Login with email and password | `/login` |
| Logout (header button) | `signOut` server action |
| Session persistence (secure cookies, refreshed on every request) | `src/middleware.ts`, `lib/supabase/middleware.ts` |
| Protected pages | `/dashboard`, `/publish`, `/admin`, `/reset-password` (and `/requests`, `/history`, `/profile` when built) |
| Form validation in the browser **and** on the server | `src/lib/auth/validation.ts` |
| Password show/hide toggle | `components/auth/PasswordField.tsx` |
| Clear error and success messages | `lib/auth/errors.ts`, alerts on each page |
| Forgot password → email link → choose new password | `/forgot-password`, `/auth/callback`, `/reset-password` |
| Email confirmation links | `/auth/callback` |
| Profile created automatically on sign-up | database trigger `handle_new_user` |
| Dashboard showing the profile | `/dashboard` |
| Administrator-only page listing accounts | `/admin` |
| Sample accounts | `npm run seed:users` |

## 2. Roles

| Account role (database) | Meaning |
|---|---|
| `member` | Every new account. Can **publish** journeys and **find/join** journeys with the same account. Publisher or passenger is decided by the action, not by a separate account. |
| `admin` | Administrator. **Cannot be chosen at sign-up.** Set only from the Supabase SQL Editor or by the seed script, using the service role. |

Account status: `active` or `suspended`. Suspended accounts are logged out and cannot log in.

## 3. Security measures

- **Passwords** are handled entirely by Supabase Auth, stored hashed (bcrypt) in `auth.users`. The app's own tables never contain passwords.
- **Secret keys:** only the public anon key reaches the browser. The service role key is used only by the seed script on your computer and by server-only code (`lib/supabase/admin.ts`, guarded by `server-only`).
- **The browser never sets roles.** Sign-up sends only name and mobile; the database trigger ignores any `role` in the request and always creates a `member`.
- **Server-side checks:** every protected page calls `requireUser()` or `requireAdmin()`, which verify the session with Supabase (`auth.getUser()`) and read the role and status from the database.
- **Middleware** redirects logged-out visitors from protected pages to the login page (first layer only).
- **Row Level Security** on `profiles`:
  - users can read only their own profile; administrators can read all;
  - users can update only their own name and mobile (column-level grants): not role, status or email;
  - no one can insert or delete profiles through the API.
- **Admin-only database function** `admin_set_account_status` checks the caller is an active admin inside the database.
- **No open redirects:** the `next` parameter accepts only paths on this site.
- **No account guessing:** "forgot password" gives the same message whether or not the email exists.
- **No public admin registration.**

## 4. Set up Supabase (one time, about 10 minutes)

### 4.1 Create the project
1. Go to **supabase.com** → **Start your project** → sign in (GitHub or email).
2. **New project**: name `rideh4`, choose a strong database password (save it), region **South Asia (Mumbai)**, then **Create new project**. Wait 1–2 minutes.

### 4.2 Run the database setup
1. In the project, open **SQL Editor** (left sidebar) → **New query**.
2. Open `supabase/migrations/20261206000000_profiles_and_roles.sql` in Notepad, copy everything, paste it into the editor.
3. Click **Run**. You should see "Success. No rows returned".

### 4.3 Auth settings
1. **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** add `http://localhost:3000/**`
2. **Authentication → Sign In / Providers → Email**:
   - For quick demos, you may turn **Confirm email** off, so new accounts can log in immediately.
   - Leave it on to test the confirmation email. Supabase's built-in email service sends only a few emails per hour, which is enough for testing.

### 4.4 Copy the keys
1. **Project Settings → API Keys** (or **Data API**):
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key (or **Publishable** key) → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key (or **Secret** key) → `SUPABASE_SERVICE_ROLE_KEY` (**keep private**)
2. In the RideH4 folder, copy `.env.example` to `.env.local` (Command Prompt: `copy .env.example .env.local`) and paste the three values into `.env.local` with Notepad.
3. Restart the server: **Ctrl + C**, then `npm run dev`.

### 4.5 Create the sample accounts
```
npm run seed:users
```
It creates three fictional members (password `RideH4-demo-2026`) and one administrator. The administrator's password is printed **once** in the terminal. Save it.

To make any other account an administrator, run in the SQL Editor:
```sql
update public.profiles set role = 'admin' where lower(email) = lower('person@example.com');
```

## 5. Test checklist

| # | Test | Expected result |
|---|---|---|
| 1 | Open `/dashboard` while logged out | Redirected to `/login?next=/dashboard` with "Please log in to continue" |
| 2 | Register with a mismatched confirm password | "The passwords don't match." under the field; nothing sent |
| 3 | Register with a weak password (`abc`) | "Use at least 8 characters." |
| 4 | Register with valid details | Confirm email off: lands on dashboard with "Your account is ready". On: "Check your email" screen |
| 5 | Supabase → Table Editor → `profiles` | New row with your name, email, role `member`, status `active` |
| 6 | Register again with the same email | "An account with this email already exists." |
| 7 | Log in with the wrong password | "Email or password is incorrect." |
| 8 | Log in with a sample account | Dashboard shows the profile; header shows name and Log out |
| 9 | Refresh the page, close and reopen the browser tab | Still logged in (session persists) |
| 10 | Click **Log out** | Login page with "You've been logged out."; `/dashboard` redirects to login again |
| 11 | As a member, open `/admin` | Redirected to dashboard with "You don't have access to that page" |
| 12 | As the administrator, open `/admin` | List of all accounts; "Admin" in the header |
| 13 | Forgot password with your real email | "If an account exists…" message; email arrives; link opens "Choose a new password"; saving goes to dashboard with "Your password has been changed" |
| 14 | Open `/reset-password` while logged out | Sent to Forgot password with "Your reset link has expired" |
| 15 | Show/hide password button | Toggles the password between dots and text |
| 16 | Suspend a test account: SQL `update public.profiles set status='suspended' where email='…';` then try to log in | "This account has been suspended." |

Sample emails ending in `.example` cannot receive mail. Use your own email to test the confirmation and reset emails.
