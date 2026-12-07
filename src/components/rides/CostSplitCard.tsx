import { Info } from "lucide-react";
import { splitEqually } from "@/lib/cost/split";
import type { CostSplitRow } from "@/lib/db/rides";
import { formatINR } from "@/utils/format";

const inr = (p: number) => formatINR(p, { alwaysShowPaise: p % 100 !== 0 });

/**
 * Cost sharing card (Part 14): equal split of the publisher's estimated total among confirmed
 * participants. Numbers come from the database (ride_cost_split), so they change as soon as a
 * passenger is accepted or cancels. Estimates only, no payments.
 */
export function CostSplitCard({
  split,
  remainingSeats,
  isPublisher,
}: {
  split: CostSplitRow;
  remainingSeats: number;
  isPublisher: boolean;
}) {
  const people = split.confirmed_participants;
  const each = split.per_participant_paise;
  const passengers = split.confirmed_passenger_seats;
  const next = remainingSeats > 0 ? splitEqually(split.total_cost_paise, people + 1) : null;

  const items = [
    { label: "Total estimated cost", value: inr(split.total_cost_paise), note: "entered by the publisher" },
    {
      label: "Confirmed participants",
      value: String(people),
      note: passengers === 0 ? "the publisher only" : `publisher + ${passengers} passenger ${passengers === 1 ? "seat" : "seats"}`,
    },
    { label: "Each participant", value: each === null ? "–" : inr(each), note: "estimated contribution", highlight: true },
  ];

  return (
    <div className="grid gap-4">
      <dl className="grid gap-3 sm:grid-cols-3">
        {items.map((i) => (
          <div key={i.label} className={i.highlight ? "rounded-md bg-blue-50 p-3 sm:p-4" : "rounded-md bg-gray-50 p-3 sm:p-4"}>
            <dt className="text-sm text-gray-500">{i.label}</dt>
            <dd className="font-display text-2xl font-bold tabular-nums">{i.value}</dd>
            <dd className="text-xs text-gray-500">{i.note}</dd>
          </div>
        ))}
      </dl>

      <div className="rounded-md border border-gray-200 p-3 text-sm text-gray-700 sm:p-4">
        <p className="font-semibold text-navy-900">How it&apos;s worked out</p>
        {each === null ? (
          <p className="mt-1">There is nobody to share the cost with yet.</p>
        ) : (
          <>
            <p className="mt-1 tabular-nums">
              {inr(split.total_cost_paise)} ÷ {people} {people === 1 ? "participant" : "participants"} ={" "}
              <span className="font-semibold">{inr(each)}</span> each
              {split.remainder_paise > 0 ? " (rounded down to the paise)" : ""}.
            </p>
            {split.remainder_paise > 0 ? (
              <p className="mt-1">
                The {split.remainder_paise} {split.remainder_paise === 1 ? "paisa" : "paise"} left over {split.remainder_paise === 1 ? "is" : "are"} added to the
                publisher&apos;s share ({inr(split.publisher_paise)}), so the shares add up to exactly {inr(split.total_cost_paise)} and no passenger
                is asked for more than an equal share.
              </p>
            ) : null}
            <p className="mt-1">
              Everyone in the car counts: the publisher and each confirmed passenger seat. Pending requests don&apos;t count until they&apos;re
              accepted, and the estimate goes up again if someone cancels.
            </p>
            {next && next.ok ? (
              <p className="mt-1">
                If one more passenger joins: {inr(split.total_cost_paise)} ÷ {people + 1} ={" "}
                <span className="font-semibold">{inr(next.split.perParticipantPaise)}</span> each.
              </p>
            ) : null}
            <p className="mt-1">
              {isPublisher
                ? "Passengers who travel only part of the route are quoted less: their share is based on the stretches they use."
                : "Travelling only part of the route? Your own share is based on the stretches you use, so it can be lower (see your contribution below)."}
            </p>
          </>
        )}
      </div>

      <p className="flex items-start gap-2 text-[13px] text-gray-500">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Estimates only. RideH4 does not collect, hold or transfer money: participants settle costs between themselves.
      </p>
    </div>
  );
}
