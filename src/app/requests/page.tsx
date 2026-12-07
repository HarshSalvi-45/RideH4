import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Inbox, Send } from "lucide-react";
import { WithdrawRequestButton } from "@/components/dashboard/ActionButtons";
import { MiniRoute } from "@/components/journeys/MiniRoute";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { RespondForm } from "@/components/requests/RespondForm";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/StatusChip";
import { requireUser } from "@/lib/auth/session";
import { listIncomingRequests, listSentRequests, type IncomingGroup, type SentRequest } from "@/lib/db/requests";
import { routeNames } from "@/lib/db/rides";
import { nowInIndia } from "@/lib/rides/validation";
import type { ChipStatus } from "@/types";
import { cn } from "@/utils/cn";
import { formatClock, formatDay, formatINR, formatRelative } from "@/utils/format";

export const metadata: Metadata = { title: "Join requests" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;

const STATUS_HELP: Record<string, string> = {
  pending: "Waiting for the publisher to answer.",
  accepted: "You're in. Your seat is reserved.",
  rejected: "The publisher declined this request.",
  withdrawn: "You withdrew this request.",
  cancelled: "Cancelled, either by you or because the journey was cancelled.",
  expired: "The journey left before the request was answered.",
};

const seatText = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;
const money = (p: number) => formatINR(p, { alwaysShowPaise: p % 100 !== 0 });

export default async function RequestsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser("/requests");
  const params = await searchParams;
  const tab = params.tab === "sent" ? "sent" : "incoming";

  const [incoming, sent] = await Promise.all([listIncomingRequests(user.id), listSentRequests(user.id)]);
  const pendingIncoming = incoming.ok ? incoming.data.reduce((n, g) => n + g.pending, 0) : 0;
  const pendingSent = sent.ok ? sent.data.filter((s) => s.request.status === "pending").length : 0;
  const now = nowInIndia();

  const tabs = [
    { key: "incoming", label: "Requests for my journeys", Icon: Inbox, count: pendingIncoming },
    { key: "sent", label: "Requests I sent", Icon: Send, count: pendingSent },
  ] as const;

  return (
    <Container className="pb-16">
      <PageHeader
        title="Join requests"
        description="Answer people who want to join your journeys, and follow the requests you've sent."
      />

      <nav aria-label="Request lists" className="flex gap-1 border-b border-gray-200">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <Link
              key={t.key}
              href={t.key === "sent" ? "/requests?tab=sent" : "/requests"}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold sm:px-4",
                active ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-navy-900",
              )}
            >
              <t.Icon aria-hidden="true" className="size-4" />
              {t.label}
              {t.count > 0 ? (
                <span className="rounded-full bg-warning-50 px-2 py-0.5 text-xs text-warning-600">
                  {t.count} pending
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="mt-6">
        {tab === "incoming" ? (
          incoming.ok ? (
            <IncomingList groups={incoming.data} now={now} />
          ) : (
            <Alert tone="error" title="Couldn't load requests">
              {incoming.error} Please try again in a moment.
            </Alert>
          )
        ) : sent.ok ? (
          <SentList items={sent.data} />
        ) : (
          <Alert tone="error" title="Couldn't load your requests">
            {sent.error} Please try again in a moment.
          </Alert>
        )}
      </div>
    </Container>
  );
}

/* ---------------------------------------------------------- Incoming */

function IncomingList({ groups, now }: { groups: IncomingGroup[]; now: { date: string; time: string } }) {
  if (groups.length === 0) {
    return (
      <Empty
        title="No requests yet"
        text="When someone asks to join a journey you've published, the request appears here and you get a notification."
        action={
          <ButtonLink href="/publish" variant="secondary">
            Publish a journey
          </ButtonLink>
        }
      />
    );
  }

  return (
    <div className="grid gap-6">
      {groups.map(({ ride, requests, pending }) => {
        const names = routeNames(ride);
        const upcoming = `${ride.departure_date} ${ride.departure_time.slice(0, 5)}` > `${now.date} ${now.time}`;
        const canAnswer = upcoming && ["open", "full"].includes(ride.status);
        return (
          <Card key={ride.id} className="grid gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link href={`/rides/${ride.id}`} className="font-sans text-lg font-semibold hover:text-blue-600">
                  {names.join(" → ")}
                </Link>
                <p className="text-sm text-gray-500">
                  {formatDay(ride.departure_date)} at {formatClock(ride.departure_time)} · {ride.available_seats} of {ride.total_seats} seats free
                  {pending > 0 ? ` · ${pending} waiting for your answer` : ""}
                </p>
              </div>
              <StatusChip status={ride.status as ChipStatus} />
            </div>

            {!canAnswer && pending > 0 ? (
              <Alert tone="info" title="This journey can't take new passengers">
                It has {ride.status === "cancelled" ? "been cancelled" : "already left"}, so pending requests can&apos;t be accepted.
              </Alert>
            ) : null}

            <ul className="grid gap-3">
              {requests.map((r) => (
                <li key={r.request.id} className="grid gap-3 rounded-md border border-gray-200 p-3 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{r.passengerName}</p>
                      <p className="text-sm text-gray-700">
                        {r.fromName} → {r.toName} · {seatText(r.request.seats_requested)} · sent {formatRelative(r.request.created_at)}
                      </p>
                    </div>
                    <StatusChip status={r.request.status as ChipStatus} />
                  </div>
                  <MiniRoute stops={names} fromIndex={r.request.pickup_index} toIndex={r.request.dropoff_index} />
                  {r.request.message ? (
                    <p className="text-sm text-gray-700">
                      <span className="font-semibold">Message:</span> &ldquo;{r.request.message}&rdquo;
                    </p>
                  ) : null}
                  <p className="text-sm text-gray-700">
                    {r.request.status === "accepted" ? "Agreed share (most they'll pay)" : "Their estimated share"}:{" "}
                    <span className="font-semibold tabular-nums">{money(r.request.estimated_contribution_paise)}</span>{" "}
                    <span className="text-gray-500">(simulated)</span>
                  </p>
                  {r.request.response_note ? (
                    <p className="text-sm text-gray-700">
                      <span className="font-semibold">Your note:</span> &ldquo;{r.request.response_note}&rdquo;
                    </p>
                  ) : null}
                  {r.request.status === "pending" && canAnswer ? (
                    <RespondForm
                      rideId={ride.id}
                      requestId={r.request.id}
                      passengerName={r.passengerName}
                      seatsAvailable={r.seatsAvailable}
                      shortOn={r.shortOn}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------- Sent */

function SentList({ items }: { items: SentRequest[] }) {
  if (items.length === 0) {
    return (
      <Empty
        title="You haven't sent any requests"
        text="Find a journey going your way and ask to join the part you need."
        action={<ButtonLink href="/find">Find a ride</ButtonLink>}
      />
    );
  }
  return (
    <ul className="grid gap-4">
      {items.map(({ request, ride, fromName, toName }) => {
        const names = routeNames(ride);
        return (
          <li key={request.id}>
            <Card className="grid gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-sans text-lg font-semibold">
                    {fromName} → {toName}
                  </p>
                  <p className="text-sm text-gray-500">
                    {formatDay(ride.departure_date)} at {formatClock(ride.departure_time)} · {seatText(request.seats_requested)} ·
                    published by {ride.publisher_name}
                  </p>
                </div>
                <StatusChip status={request.status as ChipStatus} />
              </div>
              <MiniRoute stops={names} fromIndex={request.pickup_index} toIndex={request.dropoff_index} />
              <p className="text-sm text-gray-700">{STATUS_HELP[request.status] ?? ""}</p>
              {request.response_note ? (
                <p className="text-sm text-gray-700">
                  <span className="font-semibold">Note from {ride.publisher_name}:</span> &ldquo;{request.response_note}&rdquo;
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-3">
                <p className="text-sm text-gray-700">
                  {request.status === "accepted" ? "Your share (most you'll pay)" : "Estimated share"}:{" "}
                  <span className="font-semibold tabular-nums">{money(request.estimated_contribution_paise)}</span>{" "}
                  <span className="text-gray-500">(simulated)</span>
                  <span className="block text-xs text-gray-500">
                    Sent {formatRelative(request.created_at)}
                    {request.responded_at ? ` · answered ${formatRelative(request.responded_at)}` : ""}
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  {request.status === "pending" ? <WithdrawRequestButton requestId={request.id} /> : null}
                  <Link
                    href={`/rides/${ride.id}`}
                    className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
                  >
                    View journey <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

function Empty({ title, text, action }: { title: string; text: string; action: ReactNode }) {
  return (
    <EmptyState icon={Inbox} title={title} description={text} action={action} />
  );
}
