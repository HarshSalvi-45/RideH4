import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from the reset email link, which signs the user in for this one step. */
export default async function ResetPasswordPage() {
  const current = await requireUser("/reset-password");
  return (
    <AuthShell title="Choose a new password" description={`For ${current.email}`}>
      <ResetPasswordForm />
    </AuthShell>
  );
}
