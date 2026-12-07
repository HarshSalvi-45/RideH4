import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { SetupNotice } from "@/components/auth/SetupNotice";
import { Alert } from "@/components/ui/Alert";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/validation";

export const metadata: Metadata = { title: "Log in" };

type Params = { next?: string; signedout?: string; error?: string };

const ERRORS: Record<string, { title: string; text: string }> = {
  suspended: { title: "This account has been suspended", text: "You've been logged out. Contact the administrator if you think this is a mistake." },
  link: { title: "That link is invalid or has expired", text: "Links in emails work once and expire after a while. Request a new one." },
  profile: { title: "Your account profile is missing", text: "Ask the administrator to check that the database setup has been run." },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const next = safeNext(params.next) ?? undefined;

  const current = await getCurrentUser();
  if (current && current.profile.status === "active") redirect(next ?? "/dashboard");

  const err = params.error ? ERRORS[params.error] : undefined;

  return (
    <AuthShell title="Welcome back" description="Log in to find rides, publish journeys and manage requests.">
      <SetupNotice />
      {params.signedout ? <Alert tone="success" title="You've been logged out." className="mb-5" /> : null}
      {err ? (
        <Alert tone="error" title={err.title} className="mb-5">
          {err.text}
        </Alert>
      ) : null}
      {next && !params.signedout ? (
        <Alert tone="info" title="Please log in to continue." className="mb-5" />
      ) : null}
      <LoginForm next={next} />
    </AuthShell>
  );
}
