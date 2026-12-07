import Link from "next/link";
import { cn } from "@/utils/cn";

/** RideH4 wordmark with the route mark. Use `onDark` on navy backgrounds. */
export function Logo({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="RideH4 home"
      className={cn("inline-flex items-center gap-2.5 font-display text-xl font-bold", onDark ? "text-white" : "text-navy-900", className)}
    >
      <span className="grid size-8 place-items-center rounded-[8px] bg-navy-700" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <circle cx="6" cy="17" r="3" fill="#2F6BED" />
          <circle cx="18" cy="7" r="3" fill="#FFFFFF" />
          <path d="M8.5 15.5 15.5 8.5" stroke="#C7D7FB" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span>
        Ride<span className={onDark ? "text-blue-200" : "text-blue-600"}>H4</span>
      </span>
    </Link>
  );
}
