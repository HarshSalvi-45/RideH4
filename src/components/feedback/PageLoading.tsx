import { Container } from "@/components/layout/Container";
import { JourneyCardSkeleton, Skeleton } from "@/components/ui/Skeleton";

/** Skeleton for a standard page: header plus a list of cards. */
export function PageLoading() {
  return (
    <Container className="py-6 lg:py-10" aria-busy="true">
      <span className="sr-only" role="status">
        Loading…
      </span>
      <Skeleton className="h-9 w-56 lg:h-11" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <JourneyCardSkeleton />
        <JourneyCardSkeleton />
        <JourneyCardSkeleton />
      </div>
    </Container>
  );
}
