/**
 * Supabase environment settings.
 *
 * NEXT_PUBLIC_ variables must be read with their full literal names so that
 * Next.js can inline them into browser code.
 */
const PLACEHOLDER_MARKERS = ["your-project-ref", "your-anon", "your-publishable"];

export const supabaseEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
};

/** True only when real (non-placeholder) Supabase values are present. */
export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = supabaseEnv;
  if (!url || !anonKey) return false;
  return !PLACEHOLDER_MARKERS.some((m) => url.includes(m) || anonKey.includes(m));
}

/** Returns the Supabase settings or throws a clear setup error. */
export function getSupabaseEnv(): { url: string; anonKey: string } {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and add your project URL and anon key.",
    );
  }
  return supabaseEnv;
}
