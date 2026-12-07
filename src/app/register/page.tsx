import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { SetupNotice } from "@/components/auth/SetupNotice";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign up" };

export default async function RegisterPage() {
  const current = await getCurrentUser();
  if (current && current.profile.status === "active") redirect("/dashboard");

  return (
    <AuthShell title="Create your account" description="One account lets you both find rides and publish your own.">
      <SetupNotice />
      <RegisterForm />
    </AuthShell>
  );
}
