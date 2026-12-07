import { Ban, BadgeCheck, Check, CircleCheck, CircleDot, Users } from "lucide-react";
import type { RideStatus } from "@/types/db";
import { cn } from "@/utils/cn";

/**
 * Status timeline on the journey page (Part 15): Published → Confirmed → Completed,
 * with Full shown on the Published step and Cancelled ending the line.
 * Journey status only; request statuses are shown separately.
 */
const EXPLAIN: Record<string, string> = {
  open: "Published: taking requests from passengers on the route.",
  full: "Full: every seat is booked, so no new passengers. It becomes Published again if someone cancels.",
  confirmed: "Confirmed: the publisher has closed the passenger list. The journey will go ahead with the passengers on it.",
  completed: "Completed: the journey has taken place and is in everyone's history.",
  cancelled: "Cancelled: the publisher called the journey off. It's in the history of everyone involved.",
  started: "Started: the journey is on the road.",
  expired: "Expired: the journey is no longer taking passengers.",
};

export function JourneyStatusTimeline({ status, departed }: { status: RideStatus; departed: boolean }) {
  const reached = status === "completed" ? 3 : status === "confirmed" || status === "started" ? 2 : status === "cancelled" ? 0 : 1;
  const steps = [
    { key: "published", label: status === "full" ? "Full" : "Published", Icon: status === "full" ? Users : CircleDot },
    { key: "confirmed", label: "Confirmed", Icon: BadgeCheck },
    { key: "completed", label: "Completed", Icon: CircleCheck },
  ];
  const cancelled = status === "cancelled";

  return (
    <div className="grid gap-3">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-2" aria-label="Journey status">
        {steps.map((s, i) => {
          const done = !cancelled && i + 1 < reached;
          const current = !cancelled && i + 1 === reached;
          return (
            <li key={s.key} className="flex flex-1 items-center gap-1 last:flex-none">
              <span
                aria-current={current ? "step" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-[13px] font-semibold sm:px-2.5",
                  current ? "bg-blue-600 text-white" : done ? "bg-success-50 text-success-600" : "bg-gray-100 text-gray-500",
                  cancelled && i === 0 && "bg-gray-100 text-gray-500 line-through",
                )}
              >
                {done ? <Check aria-hidden="true" className="size-3.5" /> : <s.Icon aria-hidden="true" className="hidden size-3.5 sm:block" />}
                {s.label}
                <span className="sr-only">{done ? " (done)" : current ? " (current)" : " (not yet)"}</span>
              </span>
              {i < steps.length - 1 ? (
                <span aria-hidden="true" className={cn("h-0.5 min-w-2 flex-1 rounded sm:min-w-4", done ? "bg-success-600" : "bg-gray-200")} />
              ) : null}
            </li>
          );
        })}
        {cancelled ? (
          <li className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-error-50 px-2.5 py-1 text-[13px] font-semibold text-error-600" aria-current="step">
            <Ban aria-hidden="true" className="size-3.5" /> Cancelled
          </li>
        ) : null}
      </ol>
      <p className="text-sm text-gray-700">
        {EXPLAIN[status] ?? ""}
        {departed && (status === "open" || status === "full" || status === "confirmed")
          ? " The departure time has passed: the publisher can now mark it as completed."
          : ""}
      </p>
    </div>
  );
}
