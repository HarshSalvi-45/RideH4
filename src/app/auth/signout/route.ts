import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

const REASONS = new Set(["suspended", "profile"]);

/**
 * Ends the session when a logged-in account can't continue
 * (suspended, or missing its profile), then explains why on the login page.
 * Normal logging out uses the signOut server action instead.
 */
export async function GET(request: NextRequest) {
  const reason = request.nextUrl.searchParams.get("reason") ?? "";
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  const target = REASONS.has(reason) ? `/login?error=${reason}` : "/login?signedout=1";
  return NextResponse.redirect(new URL(target, request.nextUrl.origin));
}
