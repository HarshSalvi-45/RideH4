import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { SetupNotice } from "@/components/auth/SetupNotice";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return (
    <AuthShell
      title="Reset your password"
      description="Enter the email you signed up with and we'll send you a link to choose a new password."
    >
      <SetupNotice />
      {expired ? (
        <Alert tone="warning" title="Your reset link has expired or was already used" className="mb-5">
          Request a new link below.
        </Alert>
      ) : null}
      <ForgotPasswordForm />
    </AuthShell>
  );
}
