import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * Service-role client. Bypasses Row Level Security.
 * Server-only: use solely for trusted tasks such as seeding sample data.
 * Never import this from a Client Component.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || serviceKey.startsWith("your-")) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured in .env.local.");
  }
  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
