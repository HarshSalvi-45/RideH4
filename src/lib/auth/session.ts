import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { Profile } from "@/types";

export type CurrentUser = { id: string; email: string; profile: Profile };

const PROFILE_COLUMNS = "id, full_name, email, mobile, role, status, created_at";

/**
 * The logged-in user and their profile, or null.
 * Uses supabase.auth.getUser(), which verifies the session with Supabase (never trusts the cookie alone).
 * Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", user.id).maybeSingle();
  if (!profile) {
    // Auth user without a profile (the migration was not run when they signed up)
    redirect("/auth/signout?reason=profile");
  }
  return { id: user.id, email: user.email ?? (profile as Profile).email, profile: profile as Profile };
});

/** For protected pages. Sends visitors to the login page and suspended users out. */
export async function requireUser(next = "/dashboard"): Promise<CurrentUser> {
  const current = await getCurrentUser();
  if (!current) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (current.profile.status !== "active") redirect("/auth/signout?reason=suspended");
  return current;
}

/** For administrator pages. The role is read from the database, never from the browser. */
export async function requireAdmin(next = "/admin"): Promise<CurrentUser> {
  const current = await requireUser(next);
  if (current.profile.role !== "admin") redirect("/dashboard?denied=1");
  return current;
}
