import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, ShieldCheck } from "lucide-react";
import { ModerateForm } from "@/components/admin/ModerateForm";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusChip } from "@/components/ui/StatusChip";
import { inputClasses } from "@/components/ui/TextField";
import { requireAdmin } from "@/lib/auth/session";
import {
  getAdminActivity,
  getAdminStats,
  listAdminJourneys,
  listAdminLog,
  listAdminRequests,
  listAdminUsers,
} from "@/lib/db/admin";
import type { JoinRequestStatus, RideStatus } from "@/types/db";
import { cn } from "@/utils/cn";
import { formatClock, formatDate, formatDay, formatRelative } from "@/utils/format";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
type Tab = "overview" | "users" | "journeys" | "requests" | "log";

const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "users", label: "Users" },
  { key: "journeys", label: "Journeys" },
  { key: "requests", label: "Join requests" },
  { key: "log", label: "Admin log" },
];
const JOURNEY_FILTERS: { key: RideStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Published" },
  { key: "full", label: "Full" },
  { key: "confirmed", label: "Confirmed" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];
const REQUEST_FILTERS: { key: JoinRequestStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "accepted", label: "Accepted" },
  { key: "rejected", label: "Rejected" },
  { key: "withdrawn", label: "Withdrawn" },
  { key: "cancelled", label: "Cancelled" },
];
const REMOVED = "[Removed by an administrator]";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Administrator dashboard (Part 17). Protected four times: the middleware (signed in), requireAdmin()
 * here and in every server action (role read from the database), the admin_* database functions
 * (is_admin() checked again) and Row Level Security (only admins can read other people's records).
 * Hiding the Admin link from members is only a convenience, not the protection.
 */
export default async function AdminPage({ searchParams }: { searchParams: Promise<Params> }) {
  const admin = await requireAdmin("/admin");
  const params = await searchParams;
  const tab = (TABS.find((t) => t.key === one(params.tab))?.key ?? "overview") as Tab;

  return (
    <Container className="pb-16">
      <PageHeader
        title="Admin dashboard"
        description="Monitor and moderate the RideH4 demonstration. Every action needs a reason and is logged."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-3 py-1 text-[13px] font-semibold text-white">
            <ShieldCheck aria-hidden="true" className="size-4" /> Administrator
          </span>
        }
      />

      <nav aria-label="Admin sections" className="flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-gray-200)]">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "overview" ? "/admin" : `/admin?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm font-semibold",
              tab === t.key ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-navy-900",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "overview" ? <Overview /> : null}
        {tab === "users" ? <Users search={one(params.q)} selfId={admin.id} /> : null}
        {tab === "journeys" ? <Journeys status={one(params.status)} /> : null}
        {tab === "requests" ? <Requests status={one(params.status)} /> : null}
        {tab === "log" ? <Log /> : null}
      </div>
    </Container>
  );
}

function LoadError({ what, error }: { what: string; error: string }) {
  return (
    <Alert tone="error" title={`Couldn't load ${what}`}>
      {error} Refresh the page to try again.
    </Alert>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <EmptyState icon={Inbox} title="Nothing to show" description={children} />;
}

function Filters({ base, current, items }: { base: string; current: string; items: { key: string; label: string }[] }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
      {items.map((f) => {
        const active = (current || "all") === f.key;
        return (
          <Link
            key={f.key}
            href={f.key === "all" ? base : `${base}&status=${f.key}`}
            aria-current={active ? "true" : undefined}
            className={cn(
              "inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-semibold",
              active ? "border-blue-600 bg-blue-50 text-blue-600" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50",
            )}
          >
            {f.label}
          </Link>
        );
      })}
    </div>
  );
}

async function Overview() {
  const [stats, activity] = await Promise.all([getAdminStats(), getAdminActivity(25)]);
  if (!stats.ok) return <LoadError what="the dashboard numbers" error={stats.error} />;
  const s = stats.data;
  const metrics: { label: string; value: number; href: string; note?: string }[] = [
    { label: "Registered users", value: s.total_users, href: "/admin?tab=users", note: `${s.suspended_users} suspended` },
    { label: "Published journeys", value: s.published_journeys + s.full_journeys, href: "/admin?tab=journeys&status=open", note: `${s.full_journeys} full` },
    { label: "Pending join requests", value: s.pending_requests, href: "/admin?tab=requests&status=pending" },
    { label: "Confirmed journeys", value: s.confirmed_journeys, href: "/admin?tab=journeys&status=confirmed" },
    { label: "Completed journeys", value: s.completed_journeys, href: "/admin?tab=journeys&status=completed" },
    { label: "Cancelled journeys", value: s.cancelled_journeys, href: "/admin?tab=journeys&status=cancelled" },
  ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {metrics.map((m) => (
          <Link key={m.label} href={m.href} className="rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600">
            <Card className="h-full p-4 transition-colors hover:border-blue-200 sm:p-5">
              <dt className="text-sm text-gray-500">{m.label}</dt>
              <dd className="mt-1 font-display text-3xl font-bold tabular-nums">{m.value}</dd>
              {m.note ? <dd className="mt-1 text-xs text-gray-500">{m.note}</dd> : null}
            </Card>
          </Link>
        ))}
      </dl>

      <p className="mt-4 text-sm text-gray-500">
        Last 7 days: {s.journeys_last_7_days} journeys published, {s.requests_last_7_days} join requests, {s.admin_actions_last_7_days} admin actions.
      </p>

      <Card className="mt-6">
        <h2 className="font-display text-lg font-bold">Recent platform activity</h2>
        {!activity.ok ? (
          <div className="mt-3"><LoadError what="activity" error={activity.error} /></div>
        ) : activity.data.length === 0 ? (
          <p className="mt-3 text-gray-500">No activity yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-gray-200">
            {activity.data.map((a, i) => (
              <li key={`${a.happened_at}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                <span>
                  {a.summary}
                  {a.ride_id ? (
                    <>
                      {" · "}
                      <Link href={`/rides/${a.ride_id}`} className="font-semibold text-blue-600 hover:underline">
                        View journey
                      </Link>
                    </>
                  ) : null}
                </span>
                <time dateTime={a.happened_at} className="shrink-0 text-gray-500">
                  {formatRelative(a.happened_at)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

async function Users({ search, selfId }: { search: string; selfId: string }) {
  const result = await listAdminUsers(search);
  return (
    <>
      <form action="/admin" className="mb-4 flex flex-wrap gap-2" role="search">
        <input type="hidden" name="tab" value="users" />
        <label htmlFor="admin-user-search" className="sr-only">Search users</label>
        <input
          id="admin-user-search"
          name="q"
          defaultValue={search}
          type="search"
          autoComplete="off"
          placeholder="Search by name or email"
          className={inputClasses(false, "max-w-sm")}
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
        {search ? (
          <Link href="/admin?tab=users" className="inline-flex min-h-11 items-center px-2 font-semibold text-blue-600 hover:underline">
            Clear
          </Link>
        ) : null}
      </form>
      {!result.ok ? (
        <LoadError what="users" error={result.error} />
      ) : result.data.length === 0 ? (
        <Empty>No users match that search.</Empty>
      ) : (
        <Card className="p-0 sm:p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  {["Name", "Email", "Role", "Status", "Joined", "Action"].map((h) => (
                    <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.map((u) => (
                  <tr key={u.id} className="border-b border-gray-200 align-top last:border-0">
                    <td className="px-4 py-3 font-medium">{u.full_name}</td>
                    <td className="px-4 py-3 text-gray-700">{u.email}</td>
                    <td className="px-4 py-3">{u.role === "admin" ? "Administrator" : "Member"}</td>
                    <td className="px-4 py-3">
                      <StatusChip status={u.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-700">{formatDate(u.created_at)}</td>
                    <td className="px-4 py-3">
                      {u.role === "admin" ? (
                        <span className="text-gray-500">{u.id === selfId ? "You" : "Administrator"}</span>
                      ) : u.status === "active" ? (
                        <ModerateForm
                          kind="suspend"
                          targetId={u.id}
                          label="Suspend"
                          confirmTitle={`Suspend ${u.full_name}?`}
                          confirmText="They are signed out, can't sign in, and their journeys are hidden from search until reactivated."
                        />
                      ) : (
                        <ModerateForm
                          kind="reactivate"
                          targetId={u.id}
                          label="Reactivate"
                          danger={false}
                          confirmTitle={`Reactivate ${u.full_name}?`}
                          confirmText="They can sign in again and their open journeys reappear in search."
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

async function Journeys({ status }: { status: string }) {
  const valid = JOURNEY_FILTERS.some((f) => f.key === status && f.key !== "all");
  const result = await listAdminJourneys(valid ? (status as RideStatus) : undefined);
  return (
    <>
      <Filters base="/admin?tab=journeys" current={valid ? status : "all"} items={JOURNEY_FILTERS} />
      {!result.ok ? (
        <LoadError what="journeys" error={result.error} />
      ) : result.data.length === 0 ? (
        <Empty>No journeys with this status.</Empty>
      ) : (
        <ul className="grid gap-3">
          {result.data.map((j) => {
            const active = j.status === "open" || j.status === "full" || j.status === "confirmed";
            return (
              <li key={j.id}>
                <Card className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/rides/${j.id}`} className="font-semibold text-navy-900 hover:text-blue-600 hover:underline">
                        {j.origin} → {j.destination}
                      </Link>
                      <StatusChip status={j.status} />
                    </div>
                    <p className="mt-1 text-sm text-gray-700">
                      {formatDay(j.departure_date)}, {formatClock(j.departure_time)} · by {j.publisher}
                      {j.publisherSuspended ? <span className="font-semibold text-error-600"> (suspended, hidden from search)</span> : null}
                      {" · "}
                      {j.total_seats - j.available_seats} of {j.total_seats} seats booked
                    </p>
                    {j.description ? (
                      <p className={cn("mt-2 text-sm", j.description === REMOVED ? "italic text-gray-500" : "text-gray-700")}>“{j.description}”</p>
                    ) : null}
                    {j.status === "cancelled" && j.cancel_reason ? <p className="mt-1 text-sm text-gray-500">Cancelled: {j.cancel_reason}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-start gap-2 sm:justify-end">
                    {j.description && j.description !== REMOVED ? (
                      <ModerateForm
                        kind="clear_description"
                        targetId={j.id}
                        label="Remove description"
                        confirmTitle="Remove this description?"
                        confirmText="The text is replaced with a note that an administrator removed it. The publisher is notified."
                      />
                    ) : null}
                    {active ? (
                      <ModerateForm
                        kind="remove_journey"
                        targetId={j.id}
                        label="Remove journey"
                        confirmTitle="Remove this journey?"
                        confirmText="It is cancelled, requests and seats are released, and the publisher and passengers are notified. This can't be undone."
                      />
                    ) : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

async function Requests({ status }: { status: string }) {
  const valid = REQUEST_FILTERS.some((f) => f.key === status && f.key !== "all");
  const result = await listAdminRequests(valid ? (status as JoinRequestStatus) : undefined);
  return (
    <>
      <Filters base="/admin?tab=requests" current={valid ? status : "all"} items={REQUEST_FILTERS} />
      {!result.ok ? (
        <LoadError what="join requests" error={result.error} />
      ) : result.data.length === 0 ? (
        <Empty>No join requests with this status.</Empty>
      ) : (
        <ul className="grid gap-3">
          {result.data.map((r) => {
            const hasText = (r.message && r.message !== REMOVED) || (r.response_note && r.response_note !== REMOVED);
            return (
              <li key={r.id}>
                <Card className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{r.passenger}</span>
                      <span className="text-gray-500">on</span>
                      <Link href={`/rides/${r.ride_id}`} className="font-semibold text-blue-600 hover:underline">{r.route}</Link>
                      <StatusChip status={r.status} />
                    </div>
                    <p className="mt-1 text-sm text-gray-700">
                      {r.seats_requested} {r.seats_requested === 1 ? "seat" : "seats"} · sent {formatRelative(r.created_at)}
                    </p>
                    {r.message ? <p className={cn("mt-2 text-sm", r.message === REMOVED ? "italic text-gray-500" : "text-gray-700")}>Message: “{r.message}”</p> : null}
                    {r.response_note ? (
                      <p className={cn("mt-1 text-sm", r.response_note === REMOVED ? "italic text-gray-500" : "text-gray-700")}>Publisher&apos;s note: “{r.response_note}”</p>
                    ) : null}
                  </div>
                  {hasText ? (
                    <div className="flex items-start sm:justify-end">
                      <ModerateForm
                        kind="clear_message"
                        targetId={r.id}
                        label="Remove message"
                        confirmTitle="Remove the text on this request?"
                        confirmText="The passenger's message and the publisher's note are replaced with a note that an administrator removed them."
                      />
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

async function Log() {
  const result = await listAdminLog();
  if (!result.ok) return <LoadError what="the admin log" error={result.error} />;
  if (result.data.length === 0) return <Empty>No administrator actions yet. Suspensions, removals and cleared text appear here.</Empty>;
  return (
    <Card className="p-0 sm:p-0">
      <ul className="divide-y divide-gray-200">
        {result.data.map((e) => (
          <li key={e.id} className="grid gap-1 px-4 py-3 text-sm sm:px-5">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">{e.summary}</span>
              <time dateTime={e.created_at} className="text-gray-500">{formatRelative(e.created_at)}</time>
            </div>
            <p className="text-gray-700">
              By {e.admin} · Reason: {e.reason}
              {e.target_type === "journey" ? (
                <>
                  {" · "}
                  <Link href={`/rides/${e.target_id}`} className="font-semibold text-blue-600 hover:underline">View journey</Link>
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
