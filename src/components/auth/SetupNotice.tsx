import { Alert } from "@/components/ui/Alert";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Shown on auth pages until Supabase keys are added to .env.local. */
export function SetupNotice() {
  if (isSupabaseConfigured()) return null;
  return (
    <Alert tone="warning" title="Supabase isn't connected yet" className="mb-5">
      Logging in and signing up need a Supabase project. Follow the steps in{" "}
      <code>documentation/04-authentication.md</code>, add the keys to <code>.env.local</code>, then restart{" "}
      <code>npm run dev</code>.
    </Alert>
  );
}
