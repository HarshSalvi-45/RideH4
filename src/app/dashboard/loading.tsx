import { SectionSkeleton } from "@/components/dashboard/DashboardSection";
import { Container } from "@/components/layout/Container";
import { Skeleton } from "@/components/ui/Skeleton";

export default function DashboardLoading() {
  return (
    <Container className="pb-16" aria-busy="true">
      <span className="sr-only" role="status">
        Loading your dashboard…
      </span>
      <div className="py-6 lg:py-10">
        <Skeleton className="h-9 w-72 max-w-full lg:h-11" />
        <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <SectionSkeleton title="My upcoming journeys" />
          <SectionSkeleton title="My published rides" />
        </div>
        <div className="grid content-start gap-6">
          <SectionSkeleton title="Profile" rows={1} />
          <SectionSkeleton title="Notifications" rows={3} />
        </div>
      </div>
    </Container>
  );
}
