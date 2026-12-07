import { Container } from "@/components/layout/Container";
import { JourneyCardSkeleton, Skeleton } from "@/components/ui/Skeleton";

export default function FindLoading() {
  return (
    <Container className="pb-16" aria-busy="true">
      <span className="sr-only" role="status">
        Searching for journeys…
      </span>
      <div className="py-6 lg:py-10">
        <Skeleton className="h-9 w-56 lg:h-11" />
        <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-40 w-full rounded-lg" />
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <JourneyCardSkeleton />
        <JourneyCardSkeleton />
        <JourneyCardSkeleton />
        <JourneyCardSkeleton />
      </div>
    </Container>
  );
}
