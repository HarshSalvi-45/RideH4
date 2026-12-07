import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ChevronRight } from "lucide-react";
import { MarkAllReadButton, MarkReadButton } from "@/components/dashboard/ActionButtons";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { requireUser } from "@/lib/auth/session";
import { countUnreadNotifications, listNotifications } from "@/lib/db/notifications";
import { cn } from "@/utils/cn";
import { formatDate, formatRelative, formatTime } from "@/utils/format";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;

/**
 * Notifications page (Part 16). In-app only: no SMS, email or push.
 * Row Level Security means the query can only ever return the logged-in user's notifications.
 */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireUser("/notifications");
  const show = (await searchParams).show === "unread" ? "unread" : "all";
  const [result, unread] = await Promise.all([
    listNotifications(100, { unreadOnly: show === "unread" }),
    countUnreadNotifications(),
  ]);

  const tabs = [
    { key: "all", label: "All", href: "/notifications" },
    { key: "unread", label: unread > 0 ? `Unread (${unread})` : "Unread", href: "/notifications?show=unread" },
  ];

  return (
    <Container className="pb-16">
      <PageHeader
        title="Notifications"
        description="Updates about your requests and journeys. They appear here only: RideH4 doesn't send texts, emails or push messages."
      />

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-200">
        <nav aria-label="Notification filter" className="flex gap-1">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              aria-current={show === t.key ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold sm:px-4",
                show === t.key ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-navy-900",
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {unread > 0 ? (
          <div className="pb-1.5">
            <MarkAllReadButton />
          </div>
        ) : null}
      </div>

      <div className="mt-6">
        {!result.ok ? (
          <Alert tone="error" title="Couldn't load your notifications">
            {result.error} Refresh the page to try again.
          </Alert>
        ) : result.data.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={show === "unread" ? "You're all caught up" : "No notifications yet"}
            description={
              show === "unread"
                ? "Every notification has been read."
                : "When someone asks to join your journey, or a publisher answers your request or changes a journey, it shows up here."
            }
          />
        ) : (
          <ul className="grid gap-2">
            {result.data.map((n) => (
              <li
                key={n.id}
                className={cn(
                  "grid gap-1.5 rounded-md border border-l-4 bg-white px-4 py-3",
                  n.is_read ? "border-gray-200 border-l-gray-200" : "border-blue-200 border-l-blue-600 bg-blue-50",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p className="font-semibold">
                    {n.is_read ? null : (
                      <span className="mr-2 inline-block rounded-full bg-blue-600 px-2 py-0.5 align-middle text-[11px] font-semibold text-white">
                        New
                      </span>
                    )}
                    {n.title}
                  </p>
                  <time dateTime={n.created_at} className="shrink-0 text-xs text-gray-500" title={`${formatDate(n.created_at)} ${formatTime(n.created_at)}`}>
                    {formatRelative(n.created_at)} · {formatDate(n.created_at)}, {formatTime(n.created_at)}
                  </time>
                </div>
                <p className="text-sm text-gray-700">{n.body}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {n.ride_id ? (
                    <Link
                      href={`/rides/${n.ride_id}`}
                      className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
                    >
                      View journey <ChevronRight aria-hidden="true" className="size-4" />
                    </Link>
                  ) : null}
                  {n.link && n.link.startsWith("/") && !n.link.startsWith("/rides/") ? (
                    <Link href={n.link} className="inline-flex min-h-9 items-center text-sm font-semibold text-blue-600 hover:text-blue-700">
                      {n.link.startsWith("/requests") ? "Open requests" : n.link.startsWith("/history") ? "Open history" : "Open"}
                    </Link>
                  ) : null}
                  {n.is_read ? (
                    <span className="text-xs text-gray-500">Read{n.read_at ? ` ${formatRelative(n.read_at) === "now" ? "just now" : formatRelative(n.read_at)}` : ""}</span>
                  ) : (
                    <MarkReadButton notificationId={n.id} />
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
}
