import { ShieldCheck } from "lucide-react";
import type { PublisherSummary } from "@/lib/db/rides";
import { formatDate } from "@/utils/format";

/** Public publisher information only: display name, member since and journey counts. */
export function PublisherCard({ summary, isYou }: { summary: PublisherSummary | null; isYou: boolean }) {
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
      <p className="mt-4 flex items-start gap-2 text-[13px] text-gray-500">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Phone numbers and email addresses are never shown on RideH4.
      </p>
    </div>
  );
}
