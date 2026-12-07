import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { EditRideForm } from "@/components/rides/EditRideForm";
import { Card, CardTitle } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/session";
import { getRide, getSegmentSeats, routeNames } from "@/lib/db/rides";
import { nowInIndia } from "@/lib/rides/validation";
import { formatKm } from "@/utils/format";

export const metadata: Metadata = { title: "Edit journey" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditRidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const current = await requireUser(`/rides/${id}/edit`);

  const rideRes = await getRide(id);
  if (!rideRes.ok || !rideRes.data) notFound();
  const ride = rideRes.data;

  // Only the publisher may edit (the database checks this again)
  if (ride.publisher_id !== current.id) redirect(`/rides/${id}`);
  const now = nowInIndia();
  const upcoming = `${ride.departure_date} ${ride.departure_time.slice(0, 5)}` > `${now.date} ${now.time}`;
  if (!["open", "full"].includes(ride.status) || !upcoming) redirect(`/rides/${id}`);

  const seats = await getSegmentSeats(id);
  const minSeats = seats.ok ? Math.max(0, ...seats.data.map((s) => s.booked)) : 0;

  return (
    <Container className="pb-16">
      <div className="pt-6">
        <Link href={`/rides/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-700">
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to journey
        </Link>
      </div>
      <PageHeader title="Edit journey" description={`${routeNames(ride).join(" → ")} · ${formatKm(ride.total_distance_km)}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <Card>
          <EditRideForm
            rideId={id}
            routeKm={ride.total_distance_km}
            minSeats={minSeats}
            hasPassengers={minSeats > 0}
            initial={{
              date: ride.departure_date,
              time: ride.departure_time.slice(0, 5),
              vehicle: ride.vehicle_category,
              seats: ride.total_seats,
              costRupees: String(ride.estimated_total_cost_paise / 100),
              description: ride.description ?? "",
            }}
          />
        </Card>
        <Card className="grid gap-2 text-sm text-gray-700">
          <CardTitle>What you can change</CardTitle>
          <p>Date, time, vehicle, seats, trip cost and description.</p>
          <p>The route can&apos;t be changed because passengers join for particular stretches. To change it, cancel this journey and publish a new one.</p>
          <p>If you change the date or time, everyone with a request or seat is notified.</p>
        </Card>
      </div>
    </Container>
  );
}
