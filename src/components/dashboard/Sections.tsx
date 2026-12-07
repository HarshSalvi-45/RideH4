import Link from "next/link";
import { Bell, CirclePlus, History, Inbox, Route, Search } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import {
  getMyJoinRequests,
  getMyPublishedRides,
  getMyRideHistory,
  getMyUpcomingJourneys,
  type JourneyItem,
} from "@/lib/db/dashboard";
import { countUnreadNotifications, listNotifications } from "@/lib/db/notifications";
import { routeNames } from "@/lib/db/rides";
import { cn } from "@/utils/cn";
import { formatRelative } from "@/utils/format";
import { MarkAllReadButton, WithdrawRequestButton } from "./ActionButtons";
import { DashboardSection, SectionEmpty } from "./DashboardSection";
import { Amount, JourneyRow, RoleBadge } from "./JourneyRow";

const iconCls = "mx-auto size-8";

function LoadError({ what, message }: { what: string; message: string }) {
  return (
    <Alert tone="error" title={`Couldn't load ${what}`}>
      {message} Refresh the page to try again.
    </Alert>
  );
}

function seatText(n: number) {
  return `${n} ${n === 1 ? "seat" : "seats"}`;
}

export function JourneyItemRow({ item }: { item: JourneyItem }) {
  const names = routeNames(item.ride);
  const isPub = item.role === "publisher";
  return (
    <JourneyRow
      date={item.ride.departure_date}
      time={item.ride.departure_time}
      stops={names}
      fromIndex={isPub ? undefined : item.fromIndex}
      toIndex={isPub ? undefined : item.toIndex}
      status={item.participantStatus === "cancelled" ? "cancelled" : item.ride.status}
      badge={<RoleBadge role={item.role} />}
      meta={
        isPub ? (
          <>
            {item.passengers} of {seatText(item.ride.total_seats)} booked by passengers
          </>
        ) : (
          <>
            {names[item.fromIndex]} → {names[item.toIndex]} · {seatText(item.seats)} · with {item.ride.publisher_name}
          </>
        )
      }
      aside={<Amount label={isPub ? "Trip cost" : "Your share (max)"} paise={item.amountPaise} />}
      href={`/rides/${item.ride.id}`}
    />
  );
}

/* ----------------------------- Upcoming journeys ----------------------------- */
export async function UpcomingSection({ userId }: { userId: string }) {
  const result = await getMyUpcomingJourneys(userId);
  return (
    <DashboardSection id="upcoming" title="My upcoming journeys" description="Journeys you're driving or have a confirmed seat on.">
      {!result.ok ? (
        <LoadError what="your upcoming journeys" message={result.error} />
      ) : result.data.length === 0 ? (
        <SectionEmpty
          icon={<Route className={iconCls} strokeWidth={1.5} />}
          title="Nothing coming up"
          text="When you publish a journey or a publisher accepts your request, it appears here."
          action={
            <ButtonLink href="/find" size="sm" icon={<Search aria-hidden="true" className="size-4" />}>
              Find a ride
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-3">
          {result.data.map((item) => (
            <JourneyItemRow key={`${item.role}-${item.ride.id}`} item={item} />
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}

/* ----------------------------- Published rides ----------------------------- */
export async function PublishedSection({ userId }: { userId: string }) {
  const result = await getMyPublishedRides(userId);
  return (
    <DashboardSection
      id="published"
      title="My published rides"
      description="Journeys you're offering seats on."
      action={
        <ButtonLink href="/publish" variant="secondary" size="sm" icon={<CirclePlus aria-hidden="true" className="size-4" />}>
          Publish
        </ButtonLink>
      }
    >
      {!result.ok ? (
        <LoadError what="your published rides" message={result.error} />
      ) : result.data.length === 0 ? (
        <SectionEmpty
          icon={<CirclePlus className={iconCls} strokeWidth={1.5} />}
          title="You haven't published a journey yet"
          text="Driving somewhere with empty seats? Publish it and passengers on your route can join."
        />
      ) : (
        <ul className="grid gap-3">
          {result.data.map((ride) => (
            <JourneyRow
              key={ride.id}
              date={ride.departure_date}
              time={ride.departure_time}
              stops={routeNames(ride)}
              status={ride.status}
              meta={
                <>
                  {ride.bookedSeats} of {seatText(ride.total_seats)} booked
                  {ride.pendingRequests > 0 ? (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-semibold text-warning-600">
                      <Inbox aria-hidden="true" className="size-3.5" />
                      {ride.pendingRequests} pending {ride.pendingRequests === 1 ? "request" : "requests"}
                    </span>
                  ) : null}
                </>
              }
              aside={<Amount label="Trip cost" paise={ride.estimated_total_cost_paise} />}
              href={`/rides/${ride.id}`}
            />
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}

/* ----------------------------- My join requests ----------------------------- */
export async function RequestsSection({ userId }: { userId: string }) {
  const result = await getMyJoinRequests(userId);
  return (
    <DashboardSection id="requests" title="My join requests" description="Requests you've sent to join other people's journeys.">
      {!result.ok ? (
        <LoadError what="your requests" message={result.error} />
      ) : result.data.length === 0 ? (
        <SectionEmpty
          icon={<Inbox className={iconCls} strokeWidth={1.5} />}
          title="No requests yet"
          text="Find a journey that passes your pickup and drop-off, then ask to join."
          action={
            <ButtonLink href="/find" size="sm" icon={<Search aria-hidden="true" className="size-4" />}>
              Find a ride
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-3">
          {result.data.map(({ request, ride, fromName, toName }) => (
            <JourneyRow
              key={request.id}
              date={ride.departure_date}
              time={ride.departure_time}
              stops={routeNames(ride)}
              fromIndex={request.pickup_index}
              toIndex={request.dropoff_index}
              status={request.status}
              meta={
                <>
                  {fromName} → {toName} · {seatText(request.seats_requested)} · {ride.publisher_name}
                  <span className="block text-xs text-gray-500">Sent {formatRelative(request.created_at)}</span>
                  {request.response_note ? (
                    <span className="mt-1 block text-gray-700">&ldquo;{request.response_note}&rdquo;</span>
                  ) : null}
                </>
              }
              aside={
                <Amount
                  label={request.status === "accepted" ? "Your share (max)" : "Estimated share"}
                  paise={request.estimated_contribution_paise}
                />
              }
              footer={request.status === "pending" ? <WithdrawRequestButton requestId={request.id} /> : undefined}
              href={`/rides/${ride.id}`}
            />
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}

/* ----------------------------- Ride history ----------------------------- */
export async function HistorySection({ userId }: { userId: string }) {
  const result = await getMyRideHistory(userId);
  return (
    <DashboardSection
      id="history"
      title="Ride history"
      description="Past, completed and cancelled journeys."
      action={
        <Link href="/history" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-600 hover:text-blue-700">
          See all
        </Link>
      }
    >
      {!result.ok ? (
        <LoadError what="your ride history" message={result.error} />
      ) : result.data.length === 0 ? (
        <SectionEmpty
          icon={<History className={iconCls} strokeWidth={1.5} />}
          title="No past journeys yet"
          text="Journeys you've driven or travelled on will be listed here afterwards."
        />
      ) : (
        <ul className="grid gap-3">
          {result.data.map((item) => (
            <JourneyItemRow key={`${item.role}-${item.ride.id}`} item={item} />
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}

/* ----------------------------- Notifications ----------------------------- */
export async function NotificationsSection() {
  const [result, unread] = await Promise.all([listNotifications(6), countUnreadNotifications()]);
  return (
    <DashboardSection
      id="notifications"
      title="Notifications"
      description={unread > 0 ? `${unread} unread` : "You're all caught up."}
      action={
        <div className="flex items-center gap-3">
          {unread > 0 ? <MarkAllReadButton /> : null}
          <Link href="/notifications" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-600 hover:text-blue-700">
            See all
          </Link>
        </div>
      }
    >
      {!result.ok ? (
        <LoadError what="notifications" message={result.error} />
      ) : result.data.length === 0 ? (
        <SectionEmpty
          icon={<Bell className={iconCls} strokeWidth={1.5} />}
          title="No notifications"
          text="Updates about your requests and journeys appear here."
        />
      ) : (
        <ul className="grid gap-1">
          {result.data.map((n) => (
            <li
              key={n.id}
              className={cn("rounded-md border-l-4 px-3 py-2.5", n.is_read ? "border-transparent" : "border-blue-600 bg-blue-50")}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">
                  {n.is_read ? null : <span className="sr-only">Unread: </span>}
                  {n.title}
                </p>
                <span className="shrink-0 text-xs text-gray-500">{formatRelative(n.created_at)}</span>
              </div>
              <p className="mt-0.5 text-sm text-gray-700">{n.body}</p>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}

/** Small link list shown when the user has nothing published or requested. */
export function QuickLinks() {
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm">
      <Link href="/#how-it-works" className="inline-flex min-h-11 items-center font-semibold text-blue-600 hover:text-blue-700">
        How RideH4 works
      </Link>
      <span className="text-gray-300">·</span>
      <Link href="/#cost-splitting" className="inline-flex min-h-11 items-center font-semibold text-blue-600 hover:text-blue-700">
        How costs are split
      </Link>
    </div>
  );
}

