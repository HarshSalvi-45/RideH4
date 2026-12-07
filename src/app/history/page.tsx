import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { Amount, JourneyRow, RoleBadge } from "@/components/dashboard/JourneyRow";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { ButtonLink } from "@/components/ui/Button";
import { requireUser } from "@/lib/auth/session";
import { getMyFullHistory, type HistoryItem } from "@/lib/db/dashboard";
import { routeNames } from "@/lib/db/rides";
import { cn } from "@/utils/cn";

export const metadata: Metadata = { title: "Ride history" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
type Filter = "all" | "published" | "joined" | "completed" | "cancelled";

const FILTERS: { key: Filter; label: string; test: (i: HistoryItem) => boolean; empty: string }[] = [
  { key: "all", label: "All", test: () => true, empty: "Journeys you publish or join will be listed here." },
  { key: "published", label: "Published", test: (i) => i.role === "publisher", empty: "You haven't published a journey yet." },
  { key: "joined", label: "Joined", test: (i) => i.role === "passenger", empty: "You haven't had a seat on anyone's journey yet." },
  { key: "completed", label: "Completed", test: (i) => i.isCompleted, empty: "No completed journeys yet. A journey moves here when the publisher marks it completed." },
  { key: "cancelled", label: "Cancelled", test: (i) => i.isCancelled, empty: "No cancelled journeys or seats." },
];

const seatText = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;

/**
 * Ride history (Part 16): every journey the user published or had a seat on, with date, route,
 * participation status and estimated contribution. Read from Supabase as the logged-in user,
 * so Row Level Security limits it to the user's own records.
 */
export default async function HistoryPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser("/history");
  const raw = (await searchParams).show;
  const filter = (FILTERS.find((f) => f.key === raw)?.key ?? "all") as Filter;
  const result = await getMyFullHistory(user.id);
  const active = FILTERS.find((f) => f.key === filter)!;
  const items = result.ok ? result.data.filter(active.test) : [];

  return (
    <Container className="pb-16">
      <PageHeader
        title="Ride history"
        description="Every journey you published or travelled on, with its status and your estimated contribution."
      />

      <nav aria-label="History filter" className="flex gap-1 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--color-gray-200)]">
        {FILTERS.map((f) => {
          const count = result.ok ? result.data.filter(f.test).length : 0;
          return (
            <Link
              key={f.key}
              href={f.key === "all" ? "/history" : `/history?show=${f.key}`}
              aria-current={filter === f.key ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-semibold",
                filter === f.key ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-navy-900",
              )}
            >
              {f.label}
              <span className="rounded-full bg-gray-100 px-1.5 text-xs text-gray-700">{count}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-6">
        {!result.ok ? (
          <Alert tone="error" title="Couldn't load your ride history">
            {result.error} Refresh the page to try again.
          </Alert>
        ) : items.length === 0 ? (
          <EmptyState
            icon={History}
            title="Nothing here yet"
            description={active.empty}
            action={
              <ButtonLink href="/dashboard" variant="secondary">
                Back to dashboard
              </ButtonLink>
            }
          />
        ) : (
          <ul className="grid gap-3">
            {items.map((item) => {
              const names = routeNames(item.ride);
              const isPub = item.role === "publisher";
              return (
                <JourneyRow
                  key={`${item.role}-${item.ride.id}`}
                  date={item.ride.departure_date}
                  time={item.ride.departure_time}
                  stops={names}
                  fromIndex={isPub ? undefined : item.fromIndex}
                  toIndex={isPub ? undefined : item.toIndex}
                  status={item.participantStatus === "cancelled" && item.ride.status !== "cancelled" ? "cancelled" : item.ride.status}
                  badge={<RoleBadge role={item.role} />}
                  meta={
                    <>
                      <span className="block font-semibold text-navy-900">{item.participation}</span>
                      {isPub ? (
                        <>
                          {names[0]} → {names[names.length - 1]} · {item.passengers} of {seatText(item.ride.total_seats)} booked by passengers
                        </>
                      ) : (
                        <>
                          {names[item.fromIndex]} → {names[item.toIndex]} · {seatText(item.seats)} · with {item.ride.publisher_name}
                        </>
                      )}
                    </>
                  }
                  aside={
                    <Amount
                      label={item.isCancelled ? "Estimated share (not due)" : "Your estimated share"}
                      paise={item.myContributionPaise}
                    />
                  }
                  href={`/rides/${item.ride.id}`}
                />
              );
            })}
          </ul>
        )}
      </div>
      <p className="mt-6 text-[13px] text-gray-500">
        Contributions are estimates only. RideH4 does not collect or transfer money. A publisher&apos;s share is the equal split of the
        trip cost among everyone confirmed; a passenger&apos;s share is the most they agreed to pay for their part of the route.
      </p>
    </Container>
  );
}
