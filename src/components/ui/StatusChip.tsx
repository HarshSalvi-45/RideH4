import {
  BadgeCheck,
  Ban,
  Check,
  CircleCheck,
  CircleDot,
  CircleMinus,
  Clock,
  FlaskConical,
  Navigation,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ChipStatus } from "@/types";
import { cn } from "@/utils/cn";

type Style = { label: string; className: string; Icon: LucideIcon };

const info = "bg-info-50 text-info-600";
const ok = "bg-success-50 text-success-600";
const warn = "bg-warning-50 text-warning-600";
const err = "bg-error-50 text-error-600";
const neutral = "bg-gray-100 text-gray-500";

/** Status → label, colour and icon (design system 7.6). Status is never shown by colour alone. */
const STYLES: Record<ChipStatus, Style> = {
  draft: { label: "Draft", className: neutral, Icon: CircleMinus },
  open: { label: "Published", className: info, Icon: CircleDot },
  full: { label: "Full", className: neutral, Icon: Users },
  confirmed: { label: "Confirmed", className: ok, Icon: BadgeCheck },
  started: { label: "Started", className: info, Icon: Navigation },
  completed: { label: "Completed", className: ok, Icon: CircleCheck },
  cancelled: { label: "Cancelled", className: err, Icon: Ban },
  expired: { label: "Expired", className: neutral, Icon: CircleMinus },
  pending: { label: "Pending", className: warn, Icon: Clock },
  accepted: { label: "Accepted", className: ok, Icon: Check },
  rejected: { label: "Rejected", className: err, Icon: X },
  withdrawn: { label: "Withdrawn", className: neutral, Icon: CircleMinus },
  active: { label: "Active", className: ok, Icon: CircleCheck },
  suspended: { label: "Suspended", className: err, Icon: Ban },
  simulated: { label: "Simulated", className: "bg-white text-info-600 ring-1 ring-blue-200", Icon: FlaskConical },
};

export function StatusChip({ status, className }: { status: ChipStatus; className?: string }) {
  const s = STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 pr-2.5 pl-2 text-[13px] font-semibold",
        s.className,
        className,
      )}
    >
      <s.Icon aria-hidden="true" className="size-3.5" strokeWidth={2} />
      {s.label}
    </span>
  );
}
