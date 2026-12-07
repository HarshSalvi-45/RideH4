import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, Lock } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { Card, CardTitle } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/session";
import { formatDate } from "@/utils/format";

export const metadata: Metadata = { title: "Your profile" };

export default async function ProfilePage() {
  const { profile } = await requireUser("/profile");

  const locked: [string, string][] = [
    ["Email", profile.email],
    ["Account type", profile.role === "admin" ? "Administrator" : "Member · can publish and find rides"],
    ["Status", profile.status === "active" ? "Active" : "Suspended"],
    ["Member since", formatDate(profile.created_at)],
  ];

  return (
    <Container className="pb-16">
      <PageHeader title="Your profile" description="Update your name and mobile number. Other details are managed by RideH4." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card>
          <CardTitle>Personal details</CardTitle>
          <div className="mt-5">
            <ProfileForm fullName={profile.full_name} mobile={profile.mobile} />
          </div>
        </Card>

        <div className="grid content-start gap-6">
          <Card>
            <CardTitle className="flex items-center gap-2">
              <Lock aria-hidden="true" className="size-4 text-gray-500" /> Account details
            </CardTitle>
            <dl className="mt-3">
              {locked.map(([k, v]) => (
                <div key={k} className="grid gap-0.5 border-b border-gray-200 py-3 last:border-0">
                  <dt className="text-sm text-gray-500">{k}</dt>
                  <dd className="font-medium break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[13px] text-gray-500">These can't be changed here. Contact the administrator if something is wrong.</p>
          </Card>
          <Card>
            <CardTitle className="flex items-center gap-2">
              <KeyRound aria-hidden="true" className="size-4 text-gray-500" /> Password
            </CardTitle>
            <p className="mt-2 text-gray-700">
              To change your password, log out and use{" "}
              <Link href="/forgot-password" className="font-semibold text-blue-600 hover:text-blue-700">
                Forgot password
              </Link>
              . We&apos;ll email you a secure link.
            </p>
          </Card>
        </div>
      </div>
    </Container>
  );
}
