import { ShieldCheck, Star } from "lucide-react";
import type { RatingSummary } from "@/lib/db/trust";
import type { PublisherSummary } from "@/lib/db/rides";
import { formatDate } from "@/utils/format";

/** Public publisher information only: display name, member since and journey counts. */
export function PublisherCard({ summary, isYou, rating, reviews = [] }: {
  summary: PublisherSummary | null;
  isYou: boolean;
  rating?: RatingSummary;
  reviews?: { stars: number; comment: string; created_at: string }[];
}) {
  const name = summary?.display_name ?? "A member";
  const initials = name.replace(".", "").split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="font-sans text-lg font-semibold">Publisher</h2>
      <div className="mt-4 flex items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-navy-700 font-semibold text-white" aria-hidden="true">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="font-semibold">
            {name}
            {isYou ? <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">You</span> : null}
          </p>
          {summary ? <p className="text-sm text-gray-500">Member since {formatDate(summary.member_since)}</p> : null}
          {rating ? (
            <p className="mt-0.5 flex items-center gap-1 text-sm">
              <Star aria-hidden="true" className="size-4 fill-star-400 text-star-400" />
              {rating.ratings > 0 ? (
                <>
                  <span className="font-semibold">{rating.average?.toFixed(1)}</span>
                  <span className="text-gray-500">
                    ({rating.ratings} {rating.ratings === 1 ? "rating" : "ratings"})
                  </span>
                </>
              ) : (
                <span className="text-gray-500">No ratings yet</span>
              )}
            </p>
          ) : null}
        </div>
      </div>
      {summary ? (
        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[
            ["Published", summary.journeys_published],
            ["Completed", summary.journeys_completed],
            ["Passengers", summary.passengers_carried],
          ].map(([k, v]) => (
            <div key={k} className="rounded-md bg-gray-50 px-2 py-2.5">
              <dd className="font-display text-xl font-bold tabular-nums">{v}</dd>
              <dt className="text-xs text-gray-500">{k}</dt>
            </div>
          ))}
        </dl>
      ) : null}
      {reviews.length ? (
        <ul className="mt-4 grid gap-2">
          {reviews.map((r) => (
            <li key={r.created_at} className="rounded-md bg-gray-50 px-3 py-2 text-sm">
              <span className="sr-only">{r.stars} out of 5: </span>
              <span aria-hidden="true" className="text-star-400">{"★".repeat(r.stars)}</span>
              <span className="text-gray-300" aria-hidden="true">{"★".repeat(5 - r.stars)}</span>
              <span className="mt-0.5 block text-gray-700">“{r.comment}”</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 flex items-start gap-2 text-[13px] text-gray-500">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Phone numbers and email addresses are never shown on RideH4.
      </p>
    </div>
  );
}
