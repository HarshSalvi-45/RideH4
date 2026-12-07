import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, CirclePlus, Info, SearchX } from "lucide-react";
import { MatchChecks, VerdictBadge } from "@/components/find/MatchExplanation";
import { SearchForm } from "@/components/find/SearchForm";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { RideCard } from "@/components/rides/RideCard";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { getCurrentUser } from "@/lib/auth/session";
import { matchRides, type MatchedRide, type MatchOutcome } from "@/lib/db/matching";
import { searchRides, type SearchResult } from "@/lib/db/search";
import { hasFilters, parseSearch, searchHref, validateSearch, type SearchQuery } from "@/lib/rides/search";
import { addDays, nowInIndia } from "@/lib/rides/validation";
import { formatClock, formatDay } from "@/utils/format";

export const metadata: Metadata = { title: "Find a ride" };

type Params = Record<string, string | string[] | undefined>;

function describe(q: SearchQuery): string {
  const parts: string[] = [];
  if (q.from || q.to) parts.push(`${q.from || "anywhere"} → ${q.to || "anywhere"}`);
  if (q.date) parts.push(formatDay(q.date));
  if (q.time) parts.push(`around ${formatClock(q.time)}`);
  if (q.seats > 1) parts.push(`${q.seats} seats`);
  if (q.vehicle) parts.push(q.vehicle === "suv" ? "SUV" : "Car");
  if (q.after || q.before) parts.push(`leaving ${q.after || "any time"}–${q.before || "any time"}`);
  return parts.join(" · ");
}

export default async function FindPage({ searchParams }: { searchParams: Promise<Params> }) {
  const q = parseSearch(await searchParams);
  const today = nowInIndia().date;
  const errors = validateSearch(q, today);
  const valid = Object.keys(errors).length === 0;
  // With both places, use the route compatibility matcher (Part 11); otherwise browse with search_rides.
  const matching = valid && Boolean(q.from && q.to);

  const [current, browse, matched] = await Promise.all([
    getCurrentUser(),
    valid && !matching ? searchRides(q) : Promise.resolve(null),
    matching ? matchRides(q) : Promise.resolve(null),
  ]);
  const loadError = matched && !matched.ok ? matched.error : browse && !browse.ok ? browse.error : null;
  const searched = Boolean(q.from || q.to || q.date || q.time || hasFilters(q));

  // Suggestions for empty results
  const suggestions: { label: string; href: string }[] = [];
  // Only for a valid date: addDays() on text such as "not-a-date" would throw and break the page
  if (q.date && !errors.date) {
    const prev = addDays(q.date, -1);
    if (prev >= today) suggestions.push({ label: formatDay(prev), href: searchHref({ ...q, date: prev }) });
    suggestions.push({ label: formatDay(addDays(q.date, 1)), href: searchHref({ ...q, date: addDays(q.date, 1) }) });
    suggestions.push({ label: "Any date", href: searchHref({ ...q, date: "" }) });
  }
  if (q.time) suggestions.push({ label: "Any time", href: searchHref({ ...q, time: "" }) });
  if (hasFilters(q)) suggestions.push({ label: "Remove filters", href: searchHref({ from: q.from, to: q.to, date: q.date, time: q.time }) });
  if (q.from && q.to) suggestions.push({ label: `${q.to} → ${q.from}`, href: searchHref({ ...q, from: q.to, to: q.from }) });
  if (searched) suggestions.push({ label: "All upcoming journeys", href: "/find" });

  const emptyState = (
    <EmptyState
      className="mt-4"
      icon={SearchX}
      title={searched ? "Nothing matches that search yet" : "No upcoming journeys yet"}
      description={
        searched
          ? "No open journey passes your pickup and then your drop-off with enough free seats. Try a nearby date, fewer filters, or another place."
          : "Be the first: publish a journey you're already making and others can join part of it."
      }
      action={
        <>
          {suggestions.length ? (
            <div className="flex flex-wrap justify-center gap-2">
              {suggestions.map((s) => (
                <Link
                  key={s.href + s.label}
                  href={s.href}
                  className="inline-flex min-h-11 items-center rounded-md border border-gray-300 bg-white px-3 text-sm font-semibold hover:bg-gray-50"
                >
                  {s.label}
                </Link>
              ))}
            </div>
          ) : null}
          <ButtonLink href="/publish" variant="secondary" icon={<CirclePlus aria-hidden="true" className="size-4" />}>
            Publish your own journey
          </ButtonLink>
        </>
      }
    />
  );

  return (
    <Container className="pb-16">
      <PageHeader
        title="Find a ride"
        description="Journeys that pass your pickup and then your drop-off, including people going further than you."
      />

      <SearchForm initial={q} serverErrors={errors} />

      <section aria-labelledby="results-title" aria-live="polite" className="mt-8">
        {!valid ? (
          <Alert tone="warning" title="Check your search">
            Fix the highlighted fields above, then search again.
          </Alert>
        ) : loadError !== null ? (
          <Alert tone="error" title="Couldn't load journeys">
            {loadError} Please try again in a moment.
          </Alert>
        ) : matched?.ok ? (
          <MatchResults outcome={matched.data} q={q} currentId={current?.id} emptyState={emptyState} />
        ) : browse?.ok ? (
          <BrowseResults rides={browse.data} q={q} searched={searched} currentId={current?.id} emptyState={emptyState} />
        ) : null}
      </section>
    </Container>
  );
}

/* ----------------------------------------------------------- Browse mode */

function BrowseResults({
  rides,
  q,
  searched,
  currentId,
  emptyState,
}: {
  rides: SearchResult[];
  q: SearchQuery;
  searched: boolean;
  currentId?: string;
  emptyState: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="results-title" className="font-sans text-lg font-semibold">
            {rides.length === 0
              ? "No journeys found"
              : `${rides.length} ${rides.length === 1 ? "journey" : "journeys"}${searched ? "" : " coming up"}`}
          </h2>
          {searched ? <p className="text-sm text-gray-500">{describe(q)}</p> : null}
        </div>
        {rides.length > 0 ? (
          <p className="flex items-center gap-1.5 text-sm text-gray-500">
            <Info aria-hidden="true" className="size-4" />
            {q.time ? "Closest to your preferred time first" : "Soonest first"} · enter both places to check route compatibility
          </p>
        ) : null}
      </div>
      {rides.length > 0 ? (
        <ul className="mt-4 grid gap-4 lg:grid-cols-2">
          {rides.map((r) => (
            <RideCard key={r.ride.id} result={r} seats={q.seats} isOwn={currentId === r.ride.publisher_id} />
          ))}
        </ul>
      ) : (
        emptyState
      )}
    </>
  );
}

/* ------------------------------------------------------- Matching mode */

function MatchGroup({
  id,
  title,
  note,
  items,
  q,
  currentId,
}: {
  id: string;
  title: string;
  note: string;
  items: MatchedRide[];
  q: SearchQuery;
  currentId?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mt-6">
      <h3 id={id} className="font-sans text-base font-semibold">
        {title} <span className="text-gray-500">({items.length})</span>
      </h3>
      <p className="text-sm text-gray-500">{note}</p>
      <ul className="mt-3 grid items-start gap-4 lg:grid-cols-2">
        {items.map((r) => (
          <RideCard key={r.ride.id} result={r} match={r.match} seats={q.seats} isOwn={currentId === r.ride.publisher_id} />
        ))}
      </ul>
    </section>
  );
}

function MatchResults({
  outcome,
  q,
  currentId,
  emptyState,
}: {
  outcome: MatchOutcome;
  q: SearchQuery;
  currentId?: string;
  emptyState: ReactNode;
}) {
  const compatible = outcome.matches.filter((m) => m.match.verdict === "compatible");
  const potential = outcome.matches.filter((m) => m.match.verdict === "potential");
  const { rejected } = outcome;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="results-title" className="font-sans text-lg font-semibold">
            {outcome.matches.length === 0
              ? "No compatible journeys"
              : `${compatible.length} compatible · ${potential.length} potentially compatible`}
          </h2>
          <p className="text-sm text-gray-500">{describe(q)}</p>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-gray-500">
          <Info aria-hidden="true" className="size-4" />
          Checked {outcome.checked} upcoming {outcome.checked === 1 ? "journey" : "journeys"} by route, order, date, time and seats
        </p>
      </div>

      <MatchGroup
        id="compatible-title"
        title="Compatible"
        note="Every check passes: your pickup and drop-off are on the route in the right order, on your date and time, with seats free."
        items={compatible}
        q={q}
        currentId={currentId}
      />
      <MatchGroup
        id="potential-title"
        title="Potentially compatible"
        note="Nothing rules these out, but something needs checking with the publisher: a nearby place, the day next to yours, or a time a little further off."
        items={potential}
        q={q}
        currentId={currentId}
      />

      {outcome.matches.length === 0 ? emptyState : null}

      {rejected.length > 0 ? (
        <details className="mt-8 rounded-lg border border-gray-200 bg-white px-4 py-3 sm:px-6">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
            Why {rejected.length} other {rejected.length === 1 ? "journey doesn't" : "journeys don't"} match
          </summary>
          <ul className="mt-2 divide-y divide-gray-200">
            {rejected.map(({ ride, match }) => (
              <li key={ride.id} className="grid gap-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/rides/${ride.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                  >
                    {[ride.origin, ...ride.stops.map((s) => s.place_name), ride.destination].join(" → ")}
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </Link>
                  <VerdictBadge verdict={match.verdict} />
                </div>
                <p className="text-sm text-gray-500">
                  {formatDay(ride.departure_date)} at {formatClock(ride.departure_time)} · {ride.publisher_name}
                </p>
                <p className="text-sm font-medium">{match.summary}</p>
                <details className="text-sm">
                  <summary className="cursor-pointer text-blue-600">All checks</summary>
                  <div className="pt-2">
                    <MatchChecks match={match} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
