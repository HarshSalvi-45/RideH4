import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MiniRoute } from "@/components/journeys/MiniRoute";
import { StatusChip } from "@/components/ui/StatusChip";
import type { ChipStatus } from "@/types";
import { formatClock, formatDay, formatINR } from "@/utils/format";

/** One journey in a dashboard list: when, the route (with the user's part highlighted), status and details. */
export function JourneyRow({
  date,
  time,
  stops,
  fromIndex,
  toIndex,
  status,
  badge,
  meta,
  aside,
  footer,
  href,
}: {
  date: string;
  time: string;
  stops: string[];
  fromIndex?: number;
  toIndex?: number;
  status: ChipStatus;
  badge?: ReactNode;
  meta: ReactNode;
  aside?: ReactNode;
  footer?: ReactNode;
  href?: string;
}) {
  return (
    <li className="grid gap-3 rounded-md border border-gray-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-lg font-bold">{formatClock(time)}</span>
          <span className="text-sm text-gray-500">{formatDay(date)}</span>
          {badge}
        </div>
        <StatusChip status={status} />
      </div>
      <MiniRoute stops={stops} fromIndex={fromIndex} toIndex={toIndex} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="text-sm text-gray-700">{meta}</div>
        {aside}
      </div>
      {footer || href ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-3 empty:hidden">
          {footer ?? <span />}
          {href ? (
            <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700">
              View journey <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function RoleBadge({ role }: { role: "publisher" | "passenger" }) {
  return (
    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">
      {role === "publisher" ? "You're driving" : "Passenger"}
    </span>
  );
}

export function Amount({ label, paise }: { label: string; paise: number }) {
  return (
    <div className="text-right">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="font-display text-lg font-bold whitespace-nowrap tabular-nums">{formatINR(paise, { alwaysShowPaise: paise % 100 !== 0 })}</p>
    </div>
  );
}
