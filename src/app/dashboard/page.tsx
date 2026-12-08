import type { Metadata } from "next";
import { expireStale } from "@/lib/db/trust";
import Link from "next/link";
import { Suspense } from "react";
import { CirclePlus, Search, ShieldCheck, UserRound } from "lucide-react";
import { SectionSkeleton } from "@/components/dashboard/DashboardSection";
import {
  HistorySection,
  NotificationsSection,
  PublishedSection,
  QuickLinks,
  RequestsSection,
  UpcomingSection,
} from "@/components/dashboard/Sections";
import { Container } from "@/components/layout/Container";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/session";
import { TIMEZONE } from "@/lib/constants";
import { formatDate } from "@/utils/format";

export const metadata: Metadata = { title: "Dashboard" };

type Params = { welcome?: string; passwordUpdated?: string; denied?: string };

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TIMEZONE }).format(new Date()));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { id, profile } = await requireUser("/dashboard");
  await expireStale();
  const params = await searchParams;
  const firstName = profile.full_name.split(" ")[0];
  const isAdmin = profile.role === "admin";

  return (
    <Container className="pb-16">
      {/* Welcome */}
      <div className="flex flex-col gap-5 py-6 lg:flex-row lg:items-end lg:justify-between lg:py-10">
        <div>
          <h1 className="text-2xl font-bold lg:text-4xl">
            {greeting()}, {firstName}
          </h1>
          <p className="mt-2 text-gray-500">Your journeys, requests and updates in one place.</p>
          <div className="mt-2">
            <QuickLinks />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <ButtonLink href="/find" size="lg" icon={<Search aria-hidden="true" className="size-5" />}>
            Find a ride
          </ButtonLink>
          <ButtonLink href="/publish" variant="secondary" size="lg" icon={<CirclePlus aria-hidden="true" className="size-5" />}>
            Publish a ride
          </ButtonLink>
        </div>
      </div>

      <div className="grid gap-3 empty:hidden">
        {params.welcome ? (
          <Alert tone="success" title="Your account is ready">
            Welcome to RideH4. You can find rides and publish your own with this one account.
          </Alert>
        ) : null}
        {params.passwordUpdated ? <Alert tone="success" title="Your password has been changed." /> : null}
        {params.denied ? (
          <Alert tone="error" title="You don't have access to that page">
            The administrator area is only for administrator accounts.
          </Alert>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        {/* Main column */}
        <div className="grid content-start gap-6">
          <Suspense fallback={<SectionSkeleton title="My upcoming journeys" />}>
            <UpcomingSection userId={id} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton title="My published rides" />}>
            <PublishedSection userId={id} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton title="My join requests" />}>
            <RequestsSection userId={id} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton title="Ride history" rows={1} />}>
            <HistorySection userId={id} />
          </Suspense>
        </div>

        {/* Side column */}
        <div className="grid content-start gap-6">
          <Card>
            <div className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-navy-700 font-semibold text-white">
                {profile.full_name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("")}
              </span>
              <div className="min-w-0">
                <CardTitle className="truncate">{profile.full_name}</CardTitle>
                <p className="truncate text-sm text-gray-500">{profile.email}</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-gray-500">Account</dt>
                <dd className="font-medium">{isAdmin ? "Administrator" : "Member"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Member since</dt>
                <dd className="font-medium">{formatDate(profile.created_at)}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Mobile</dt>
                <dd className="font-medium">{profile.mobile ? `+91 ${profile.mobile}` : "Not added"}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Status</dt>
                <dd className="font-medium text-success-600">Active</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <ButtonLink href="/profile" variant="secondary" size="sm" icon={<UserRound aria-hidden="true" className="size-4" />}>
                Edit profile
              </ButtonLink>
              {isAdmin ? (
                <ButtonLink href="/admin" variant="secondary" size="sm" icon={<ShieldCheck aria-hidden="true" className="size-4" />}>
                  Admin area
                </ButtonLink>
              ) : null}
            </div>
          </Card>

          <Suspense fallback={<SectionSkeleton title="Notifications" rows={3} />}>
            <NotificationsSection />
          </Suspense>

          <p className="text-center text-xs text-gray-500">
            Shares are simulated. No real money is involved.{" "}
            <Link href="/terms" className="underline underline-offset-2">
              Demo terms
            </Link>
          </p>
        </div>
      </div>
    </Container>
  );
}
