import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Ban, Car, CalendarDays, Clock, LogIn, Pencil } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { CancelRideForm } from "@/components/rides/CancelRideForm";
import { CancelSeatButton, RequestJoinForm, WithdrawFromRideButton } from "@/components/rides/JoinButtons";
import { PartPicker } from "@/components/rides/PartPicker";
import { RespondForm } from "@/components/requests/RespondForm";
import { PublisherCard } from "@/components/rides/PublisherCard";
import { RouteStrip } from "@/components/rides/RouteStrip";
import { SeatSummary } from "@/components/rides/SeatSummary";
import { JourneyStatusTimeline } from "@/components/rides/JourneyStatusTimeline";
import { StatusActions } from "@/components/rides/StatusActions";
import { CostSplitCard } from "@/components/rides/CostSplitCard";
import { RouteTimeline } from "@/components/rides/RouteTimeline";
import { RouteMap } from "@/components/map/RouteMap";
import { LiveLocationCard } from "@/components/map/LiveLocationCard";
import { getRideLocation } from "@/lib/db/location";
import { getRidePayments } from "@/lib/db/payments";
import { razorpayConfig } from "@/lib/payments/razorpay";
import { PassengerPaymentCard, PublisherPaymentsCard } from "@/components/payments/PaymentCard";
import { BoardingCodeCard } from "@/components/trust/BoardingCodeCard";
import { BoardingCheck } from "@/components/trust/BoardingCheck";
import { RateMember } from "@/components/trust/RateMember";
import { SafetyCard } from "@/components/trust/SafetyCard";
import { expireStale, getBoardingStatus, getMyBoardingCode, getMyRatings, getRatingSummary, getRecentReviews } from "@/lib/db/trust";
import { routePoints } from "@/lib/db/places";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/StatusChip";
import { getCurrentUser } from "@/lib/auth/session";
import {
  estimateContribution,
  getMyParticipation,
  getMyRequestForRide,
  getPublisherSummary,
  getRide,
  getCostSplit,
  getSeatSummary,
  getSegmentSeats,
  listRequestsForRide,
  routeNames,
} from "@/lib/db/rides";
import { nowInIndia } from "@/lib/rides/validation";
import { createClient } from "@/lib/supabase/server";
import { formatClock, formatDay, formatINR, formatKm, formatRelative } from "@/utils/format";

export const metadata: Metadata = { title: "Journey" };
// Always read the latest seats, status and requests from the database
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = { published?: string; updated?: string; cancelled?: string; from?: string; to?: string; seats?: string };

const inr = (p: number) => formatINR(p, { alwaysShowPaise: p % 100 !== 0 });

const UNAVAILABLE: Record<string, { title: string; text: string }> = {
  cancelled: { title: "This journey was cancelled", text: "The publisher cancelled it, so it isn't taking passengers." },
  completed: { title: "This journey has finished", text: "It has already been completed." },
  started: { title: "This journey has started", text: "It is on the road and can't take new passengers." },
  expired: { title: "This journey has expired", text: "It is no longer taking passengers." },
  confirmed: { title: "The publisher has confirmed this journey", text: "The passenger list is closed, so it isn't taking new requests. Look for another journey on the same route." },
  full: { title: "This journey is full", text: "Every seat on every stretch is booked. Look for another journey on the same route." },
  departed: { title: "This journey has already left", text: "Its departure time has passed." },
};

export default async function RidePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { id } = await params;
  const flags = await searchParams;
  if (!UUID_RE.test(id)) notFound();

  await expireStale();
  const [current, rideRes] = await Promise.all([getCurrentUser(), getRide(id)]);
  if (!rideRes.ok) {
    return (
      <Container className="py-10">
        <Alert tone="error" title="Couldn't load this journey">
          {rideRes.error} Refresh the page to try again.
        </Alert>
      </Container>
    );
  }
  // Not found, or not visible to this user (Row Level Security)
  const ride = rideRes.data;
  if (!ride) notFound();

  const isPublisher = current?.id === ride.publisher_id;
  const names = routeNames(ride);
  const last = names.length - 1;
  const points = names.map((name, i) => ({
    name,
    km: i === 0 ? 0 : i === last ? ride.total_distance_km : (ride.stops[i - 1]?.km_from_origin ?? 0),
    time: i === 0 ? ride.departure_time : (ride.stops[i - 1]?.planned_time ?? null),
  }));

  // Viewer's own request / seat (a passenger can only ever see their own)
  const [summary, seatsRes, myRequest, mySeat, seatSummary, costSplit, mapPoints] = await Promise.all([
    getPublisherSummary(ride.publisher_id),
    getSegmentSeats(id),
    current && !isPublisher ? getMyRequestForRide(id, current.id) : Promise.resolve(null),
    current && !isPublisher ? getMyParticipation(id, current.id) : Promise.resolve(null),
    getSeatSummary(id),
    getCostSplit(id),
    routePoints(names),
  ]);
  const free = seatsRes.ok ? seatsRes.data.map((s) => s.free) : [];
  const maxBooked = seatsRes.ok ? Math.max(0, ...seatsRes.data.map((s) => s.booked)) : 0;

  // The part being looked at: from the address, the viewer's request, or the whole route
  const reqPart = mySeat
    ? ([mySeat.pickup_index, mySeat.dropoff_index] as const)
    : myRequest && myRequest.status === "pending"
      ? ([myRequest.pickup_index, myRequest.dropoff_index] as const)
      : null;
  const pf = Number(flags.from);
  const pt = Number(flags.to);
  const urlPart = Number.isInteger(pf) && Number.isInteger(pt) && pf >= 0 && pt > pf && pt <= last ? ([pf, pt] as const) : null;
  const part: [number, number] = reqPart ? [reqPart[0], reqPart[1]] : urlPart ? [urlPart[0], urlPart[1]] : [0, last];
  const seats = mySeat?.seats ?? Math.min(4, Math.max(1, Number(flags.seats) || 1));
  const partFree = free.length ? Math.min(...free.slice(part[0], part[1])) : 0;
  const estimate = !isPublisher && !mySeat ? await estimateContribution(id, part[0], part[1], seats) : null;

  const now = nowInIndia();
  const activeTrip = ["open", "full", "confirmed"].includes(ride.status);
  const liveRole: "driver" | "passenger" | null = !activeTrip ? null : isPublisher ? "driver" : mySeat ? "passenger" : null;
  // Payments (Razorpay test mode): passengers pay their agreed share; the publisher sees who paid
  const showPayments = ride.status !== "cancelled" && (isPublisher || Boolean(mySeat));
  const [liveInitial, payments] = await Promise.all([
    liveRole ? getRideLocation(id) : Promise.resolve(null),
    showPayments ? getRidePayments(id) : Promise.resolve([]),
  ]);
  let payPassengers: { participantId: string; passengerId: string; name: string; amountPaise: number; part: string }[] = [];
  if (isPublisher) {
    const supabase = await createClient();
    const { data: parts } = await supabase
      .from("ride_participants")
      .select("id, passenger_id, agreed_contribution_paise, pickup_index, dropoff_index, seats")
      .eq("ride_id", id)
      .eq("status", "confirmed");
    const list = (parts ?? []) as { id: string; passenger_id: string; agreed_contribution_paise: number; pickup_index: number; dropoff_index: number; seats: number }[];
    if (list.length) {
      const { data: people } = await supabase.from("public_profiles").select("id, display_name").in("id", list.map((p) => p.passenger_id));
      const nm = new Map(((people ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]));
      payPassengers = list.map((p) => ({
        participantId: p.id,
        passengerId: p.passenger_id,
        name: nm.get(p.passenger_id) ?? "A passenger",
        amountPaise: p.agreed_contribution_paise,
        part: `${names[p.pickup_index] ?? ""} → ${names[p.dropoff_index] ?? ""} · ${p.seats} ${p.seats === 1 ? "seat" : "seats"}`,
      }));
    }
  }
  // Part 22: ride OTP, safety, ratings
  const departMs = new Date(`${ride.departure_date}T${ride.departure_time.slice(0, 5)}:00+05:30`).getTime();
  const nearTrip = Date.now() > departMs - 6 * 3600_000 && Date.now() < departMs + 24 * 3600_000;
  const rateable = ride.status === "completed" && current && (isPublisher ? payPassengers.length > 0 : Boolean(mySeat));
  const [myCode, boarding, myRatings, publisherRating, publisherReviews] = await Promise.all([
    activeTrip && mySeat ? getMyBoardingCode(id) : Promise.resolve(null),
    activeTrip && isPublisher && payPassengers.length ? getBoardingStatus(id) : Promise.resolve({} as Awaited<ReturnType<typeof getBoardingStatus>>),
    rateable && current ? getMyRatings(id, current.id) : Promise.resolve({} as Awaited<ReturnType<typeof getMyRatings>>),
    getRatingSummary(ride.publisher_id),
    current ? getRecentReviews(ride.publisher_id) : Promise.resolve([]),
  ]);
  const upcoming = `${ride.departure_date} ${ride.departure_time.slice(0, 5)}` > `${now.date} ${now.time}`;
  const canChange = isPublisher && ["open", "full"].includes(ride.status) && upcoming;
  // Part 15: status management (confirm, reopen, complete, cancel) for the publisher
  const canManage = isPublisher && ["open", "full", "confirmed", "expired"].includes(ride.status);
  const unavailableKey = !["open", "full"].includes(ride.status) ? ride.status : !upcoming ? "departed" : ride.status === "full" ? "full" : null;
  const unavailable = unavailableKey ? UNAVAILABLE[unavailableKey] : undefined;

  // Publisher: requests with display names
  let requests: {
    id: string;
    name: string;
    from: string;
    to: string;
    seats: number;
    status: string;
    at: string;
    message: string | null;
    fits: boolean;
    shortOn: string | null;
  }[] = [];
  if (isPublisher) {
    const reqRes = await listRequestsForRide(id);
    if (reqRes.ok && reqRes.data.length) {
      const supabase = await createClient();
      const { data: people } = await supabase
        .from("public_profiles")
        .select("id, display_name")
        .in("id", [...new Set(reqRes.data.map((r) => r.passenger_id))]);
      const nameOf = new Map<string, string>(
        ((people ?? []) as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]),
      );
      const segSeats = seatsRes.ok ? seatsRes.data : [];
      requests = reqRes.data.map((r) => {
        const short = segSeats.find((s) => s.segment_index >= r.pickup_index && s.segment_index < r.dropoff_index && s.free < r.seats_requested);
        return {
        id: r.id,
        name: nameOf.get(r.passenger_id) ?? "A member",
        from: names[r.pickup_index] ?? "",
        to: names[r.dropoff_index] ?? "",
        seats: r.seats_requested,
        status: r.status,
        at: r.created_at,
        message: r.message,
        fits: !short,
        shortOn: short ? `${short.from_name} → ${short.to_name}` : null,
        };
      });
    }
  }
  const affected = requests.filter((r) => r.status === "pending" || r.status === "accepted").length;
  const costPerKm = ride.total_distance_km > 0 ? Math.round(ride.estimated_total_cost_paise / ride.total_distance_km) : 0;
  const loginHref = `/login?next=${encodeURIComponent(`/rides/${id}?from=${part[0]}&to=${part[1]}&seats=${seats}`)}`;

  /* ------------------------------ Join panel ------------------------------ */
  let joinPanel: ReactNode = null;
  if (!isPublisher) {
    if (mySeat) {
      joinPanel = (
        <Card className="grid gap-3 border-success-600">
          <CardTitle>You&apos;re on this journey</CardTitle>
          <p>
            <span className="font-semibold">{names[mySeat.pickup_index]} → {names[mySeat.dropoff_index]}</span> · {mySeat.seats}{" "}
            {mySeat.seats === 1 ? "seat" : "seats"}
          </p>
          <div>
            <p className="text-sm text-gray-500">Your share (most you&apos;ll pay)</p>
            <p className="font-display text-3xl font-bold tabular-nums">{inr(mySeat.agreed_contribution_paise)}</p>
            <p className="text-[13px] text-gray-700">It can only go down as others join. Simulated, no real money.</p>
          </div>
          {upcoming && ["open", "full", "confirmed"].includes(ride.status) ? <CancelSeatButton rideId={id} /> : null}
        </Card>
      );
    } else if (myRequest && myRequest.status === "pending") {
      joinPanel = (
        <Card className="grid gap-3 border-warning-600">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Request sent</CardTitle>
            <StatusChip status="pending" />
          </div>
          <p>
            <span className="font-semibold">{names[myRequest.pickup_index]} → {names[myRequest.dropoff_index]}</span> ·{" "}
            {myRequest.seats_requested} {myRequest.seats_requested === 1 ? "seat" : "seats"} · sent {formatRelative(myRequest.created_at)}
          </p>
          <div>
            <p className="text-sm text-gray-500">Estimated share</p>
            <p className="font-display text-3xl font-bold tabular-nums">{inr(myRequest.estimated_contribution_paise)}</p>
          </div>
          <p className="text-sm text-gray-700">Waiting for {ride.publisher_name} to accept. You&apos;ll get a notification.</p>
          <WithdrawFromRideButton rideId={id} requestId={myRequest.id} />
        </Card>
      );
    } else if (unavailable) {
      joinPanel = (
        <Alert tone={unavailableKey === "full" ? "warning" : "error"} title={unavailable.title}>
          {unavailable.text}{" "}
          <Link href={`/find?from=${encodeURIComponent(ride.origin)}&to=${encodeURIComponent(ride.destination)}`} className="font-semibold text-blue-600 underline">
            Find similar journeys
          </Link>
        </Alert>
      );
    } else {
      joinPanel = (
        <Card className="grid gap-4 border-blue-200">
          <CardTitle>Join this journey</CardTitle>
          {myRequest && ["rejected", "withdrawn", "cancelled"].includes(myRequest.status) ? (
            <Alert tone="info" title={`Your earlier request was ${myRequest.status === "rejected" ? "declined" : myRequest.status}`}>
              {myRequest.response_note ? `"${myRequest.response_note}" ` : ""}You can send a new one.
            </Alert>
          ) : null}
          <PartPicker names={names} from={part[0]} to={part[1]} seats={seats} />
          <div className="rounded-md bg-blue-50 p-4">
            <p className="text-sm text-gray-700">
              {names[part[0]]} → {names[part[1]]} · {partFree} {partFree === 1 ? "seat" : "seats"} free on every stretch
            </p>
            <p className="mt-2 text-sm text-gray-500">Your estimated share{seats > 1 ? ` for ${seats} seats` : ""}</p>
            <p className="font-display text-3xl font-bold tabular-nums">{estimate?.ok ? inr(estimate.data) : "–"}</p>
            <p className="text-[13px] text-gray-700">Worked out by distance; it can only go down as others join. Simulated.</p>
          </div>
          {partFree < seats ? (
            <Alert tone="warning" title="Not enough free seats on this part">
              Choose fewer seats or a different pickup or drop-off.
            </Alert>
          ) : !current ? (
            <ButtonLink href={loginHref} size="lg" fullWidth icon={<LogIn aria-hidden="true" className="size-5" />}>
              Log in to request a seat
            </ButtonLink>
          ) : (
            <RequestJoinForm
              key={`${part[0]}-${part[1]}-${seats}`}
              rideId={id}
              from={part[0]}
              to={part[1]}
              seats={seats}
              summary={`${names[part[0]]} → ${names[part[1]]}, ${seats} ${seats === 1 ? "seat" : "seats"}. The publisher decides.`}
            />
          )}
        </Card>
      );
    }
  }

  return (
    <Container className="pb-16">
      <div className="pt-6">
        <Link href={isPublisher ? "/dashboard#published" : "/find"} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700">
          <ArrowLeft aria-hidden="true" className="size-4" /> {isPublisher ? "Back to dashboard" : "Back to search"}
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-end sm:justify-between lg:py-8">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={ride.status} />
            {!upcoming && ["open", "full", "confirmed"].includes(ride.status) ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[13px] font-semibold text-gray-500">
                <Clock aria-hidden="true" className="size-3.5" /> Departed
              </span>
            ) : null}
            <StatusChip status="simulated" />
          </div>
          <h1 className="mt-3 text-2xl font-bold break-words lg:text-4xl">
            {ride.origin} → {ride.destination}
          </h1>
          <p className="mt-2 text-gray-500">
            {formatDay(ride.departure_date)} at {formatClock(ride.departure_time)} · published by {isPublisher ? "you" : ride.publisher_name}
          </p>
        </div>
        {canChange ? (
          <ButtonLink href={`/rides/${id}/edit`} variant="secondary" icon={<Pencil aria-hidden="true" className="size-4" />}>
            Edit journey
          </ButtonLink>
        ) : null}
      </div>

      <div className="grid gap-3 empty:hidden">
        {flags.published ? (
          <Alert tone="success" title="Your journey is live">
            Members travelling along your route can now find it and ask to join. You&apos;ll get a notification for each request.
          </Alert>
        ) : null}
        {flags.updated ? <Alert tone="success" title="Your changes have been saved." /> : null}
        {(flags.cancelled || ride.status === "cancelled") && isPublisher ? (
          <Alert tone="error" title="This journey has been cancelled">
            {ride.cancel_reason ? `Reason: ${ride.cancel_reason}. ` : ""}Everyone with a request or seat was notified.
          </Alert>
        ) : null}
      </div>

      <Card className="mt-3">
        <CardTitle>Journey status</CardTitle>
        <div className="mt-3">
          <JourneyStatusTimeline status={ride.status} departed={!upcoming} />
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {/* Main column */}
        <div className="grid content-start gap-6">
          <Card>
            <CardTitle>Route</CardTitle>
            <p className="mt-1 text-sm text-gray-500">
              {formatKm(ride.total_distance_km)} ·{" "}
              {ride.stops.length === 0 ? "direct, no stops" : `${ride.stops.length} ${ride.stops.length === 1 ? "stop" : "stops"} on the way`}
            </p>
            <div className="mt-4">
              <RouteStrip names={names} highlight={isPublisher ? undefined : part} />
            </div>
            <div className="mt-5">
              <RouteMap points={mapPoints} highlight={isPublisher ? undefined : part} label={`Map of the route from ${names[0]} to ${names[last]}`} />
            </div>
            <div className="mt-6 border-t border-gray-200 pt-5">
              <p className="mb-4 text-sm font-semibold text-gray-700">Stops in order, with free seats on each stretch</p>
              <RouteTimeline points={points} freeSeats={free.length ? free : undefined} totalSeats={ride.total_seats} highlight={isPublisher ? undefined : part} />
            </div>
          </Card>

          {myCode ? <BoardingCodeCard code={myCode.code} boardedAt={myCode.boarded_at} /> : null}

          {activeTrip && isPublisher && payPassengers.length ? (
            <Card className="grid gap-3">
              <CardTitle>Passengers and ride OTP</CardTitle>
              <p className="text-sm text-gray-600">When each passenger gets in, ask for their 4-digit ride OTP and enter it here.</p>
              <ul className="grid gap-3">
                {payPassengers.map((p) => (
                  <BoardingCheck
                    key={p.participantId}
                    rideId={id}
                    participantId={p.participantId}
                    name={p.name}
                    part={p.part}
                    boardedAt={boarding[p.participantId]?.boarded_at ?? null}
                    locked={boarding[p.participantId]?.locked ?? false}
                  />
                ))}
              </ul>
            </Card>
          ) : null}

          {activeTrip && nearTrip && (isPublisher || mySeat) ? (
            <SafetyCard
              summary={`${names[0]} → ${names[last]} on ${formatDay(ride.departure_date)} at ${formatClock(ride.departure_time)}${isPublisher ? "" : `, driver ${ride.publisher_name}`}`}
              rideUrl={`${process.env.NEXT_PUBLIC_SITE_URL ?? "https://rideh4.vercel.app"}/rides/${id}`}
            />
          ) : null}

          {rateable ? (
            <Card className="grid gap-3">
              <CardTitle>Rate your trip</CardTitle>
              <p className="text-sm text-gray-600">Ratings help other members travel with people they can trust.</p>
              <ul className="grid gap-3">
                {isPublisher ? (
                  payPassengers.map((p) => (
                    <RateMember
                      key={p.passengerId}
                      rideId={id}
                      rateeId={p.passengerId}
                      name={p.name}
                      role="passenger"
                      initialStars={myRatings[p.passengerId]?.stars}
                      initialComment={myRatings[p.passengerId]?.comment}
                    />
                  ))
                ) : (
                  <RateMember
                    rideId={id}
                    rateeId={ride.publisher_id}
                    name={ride.publisher_name}
                    role="driver"
                    initialStars={myRatings[ride.publisher_id]?.stars}
                    initialComment={myRatings[ride.publisher_id]?.comment}
                  />
                )}
              </ul>
            </Card>
          ) : null}

          {liveRole ? (
            <LiveLocationCard
              rideId={id}
              role={liveRole}
              driverName={ride.publisher_name}
              points={mapPoints}
              initial={liveInitial}
            />
          ) : null}

          {showPayments && mySeat && current ? (
            <PassengerPaymentCard
              rideId={id}
              configured={razorpayConfig() !== null}
              amountPaise={mySeat.agreed_contribution_paise}
              paid={payments.find((p) => p.participant_id === mySeat.id) ?? null}
              payerName={current.profile.full_name}
              payerEmail={current.email}
              payerMobile={current.profile.mobile ?? null}
              destination={ride.destination}
            />
          ) : null}
          {showPayments && isPublisher ? <PublisherPaymentsCard payments={payments} passengers={payPassengers} /> : null}

          {/* A cancelled journey has no seats or shares left to show; its history keeps the estimate. */}
          {seatSummary && ride.status !== "cancelled" ? (
            <Card className="grid gap-4">
              <CardTitle>Seats</CardTitle>
              <SeatSummary
                summary={seatSummary}
                stretches={seatsRes.ok ? seatsRes.data : []}
                pendingRequests={isPublisher ? requests.filter((r) => r.status === "pending").length : undefined}
              />
            </Card>
          ) : null}

          {costSplit && ride.status !== "cancelled" ? (
            <Card className="grid gap-4">
              <CardTitle>Cost sharing</CardTitle>
              <CostSplitCard split={costSplit} remainingSeats={seatSummary?.remaining_seats ?? 0} isPublisher={isPublisher} />
            </Card>
          ) : null}

          <Card className="grid gap-4">
            <CardTitle>Journey details</CardTitle>
            <dl className="grid gap-3 text-[15px] sm:grid-cols-2">
              <div className="flex items-center gap-3">
                <CalendarDays aria-hidden="true" className="size-5 text-gray-500" strokeWidth={1.75} />
                <dt className="sr-only">Departure</dt>
                <dd>{formatDay(ride.departure_date)}, {formatClock(ride.departure_time)}</dd>
              </div>
              <div className="flex items-center gap-3">
                <Car aria-hidden="true" className="size-5 text-gray-500" strokeWidth={1.75} />
                <dt className="sr-only">Vehicle</dt>
                <dd>{ride.vehicle_category === "suv" ? "SUV" : "Car"}</dd>
              </div>
            </dl>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md bg-gray-50 p-4">
                <p className="text-sm text-gray-500">Estimated trip cost</p>
                <p className="font-display text-2xl font-bold tabular-nums">{formatINR(ride.estimated_total_cost_paise)}</p>
                <p className="mt-1 text-[13px] text-gray-700">{formatINR(costPerKm)} per km, shared by distance among everyone in the car.</p>
              </div>
              {/* Only quote a share while the journey can still be joined, or for a passenger with a seat */}
              {!isPublisher && (mySeat || ride.status === "open" || ride.status === "full") ? (
                <div className="rounded-md bg-blue-50 p-4">
                  <p className="text-sm text-gray-500">
                    Your contribution · {names[part[0]]} → {names[part[1]]}
                  </p>
                  <p className="font-display text-2xl font-bold tabular-nums">
                    {mySeat ? inr(mySeat.agreed_contribution_paise) : estimate?.ok ? inr(estimate.data) : "–"}
                  </p>
                  <p className="mt-1 text-[13px] text-gray-700">{mySeat ? "Agreed maximum." : "Estimate, simulated."}</p>
                </div>
              ) : null}
            </div>
            <div>
              <p className="text-sm font-semibold">Description</p>
              <p className="mt-1 whitespace-pre-line text-gray-700">{ride.description || "The publisher hasn't added a description."}</p>
            </div>
            {ride.status === "cancelled" && ride.cancel_reason ? (
              <p className="flex items-center gap-2 text-sm text-error-600">
                <Ban aria-hidden="true" className="size-4" /> Cancelled: {ride.cancel_reason}
              </p>
            ) : null}
            {maxBooked > 0 ? <p className="text-sm text-gray-500">{maxBooked} of {ride.total_seats} seats booked on the busiest stretch.</p> : null}
          </Card>

          {isPublisher ? (
            <Card>
              <CardTitle>Requests to join</CardTitle>
              {requests.length === 0 ? (
                <p className="mt-2 text-gray-500">No requests yet. They&apos;ll appear here, and you&apos;ll be notified.</p>
              ) : (
                <ul className="mt-4 grid gap-2">
                  {requests.map((r) => (
                    <li key={r.id} className="grid gap-1 rounded-md border border-gray-200 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">{r.name}</p>
                        <StatusChip status={r.status as "pending"} />
                      </div>
                      <p className="text-sm text-gray-700">
                        {r.from} → {r.to} · {r.seats} {r.seats === 1 ? "seat" : "seats"} · {formatRelative(r.at)}
                      </p>
                      {r.message ? <p className="text-sm text-gray-700">&ldquo;{r.message}&rdquo;</p> : null}
                      {r.status === "pending" && canChange ? (
                        <div className="mt-2">
                          <RespondForm rideId={id} requestId={r.id} passengerName={r.name} seatsAvailable={r.fits} shortOn={r.shortOn} />
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/requests" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700">
                All requests for your journeys <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Card>
          ) : null}
        </div>

        {/* Side column */}
        <div className="grid content-start gap-6">
          {joinPanel}
          <PublisherCard summary={summary} isYou={isPublisher} rating={publisherRating} reviews={publisherReviews} />
          {canManage ? (
            <Card className="grid gap-3">
              <CardTitle>Manage journey</CardTitle>
              <StatusActions
                rideId={id}
                status={ride.status}
                departed={!upcoming}
                pendingRequests={requests.filter((r) => r.status === "pending").length}
              />
              {canChange ? (
                <>
                  <p className="text-sm text-gray-700">
                    You can change the date, time, vehicle, seats, cost and description. To change the route, cancel and publish a new journey.
                  </p>
                  <ButtonLink href={`/rides/${id}/edit`} variant="secondary" icon={<Pencil aria-hidden="true" className="size-4" />}>
                    Edit journey
                  </ButtonLink>
                </>
              ) : ride.status === "confirmed" && upcoming ? (
                <p className="text-sm text-gray-700">To edit the date, time or seats, reopen the journey first.</p>
              ) : null}
              <CancelRideForm rideId={id} affected={affected} />
            </Card>
          ) : null}
        </div>
      </div>
    </Container>
  );
}
