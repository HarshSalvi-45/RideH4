"use client";

import { useActionState } from "react";
import { BadgeCheck, CircleCheck, RotateCcw } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { changeRideStatusAction } from "@/lib/rides/actions";
import { IDLE } from "@/types";
import type { RideStatus } from "@/types/db";

type Action = "confirm" | "reopen" | "complete";

/**
 * Publisher-only status buttons (Part 15). Which buttons appear follows the same rules as the
 * database, but the database function and the status trigger are what actually decide.
 */
export function StatusActions({
  rideId,
  status,
  departed,
  pendingRequests,
}: {
  rideId: string;
  status: RideStatus;
  departed: boolean;
  pendingRequests: number;
}) {
  const [state, action, pending] = useActionState(changeRideStatusAction, IDLE);

  const options: { key: Action; label: string; busy: string; text: string; Icon: typeof BadgeCheck; variant: "primary" | "secondary" }[] = [];
  if (!departed && (status === "open" || status === "full")) {
    options.push({
      key: "confirm",
      label: "Confirm journey",
      busy: "Confirming…",
      Icon: BadgeCheck,
      variant: "primary",
      text:
        pendingRequests > 0
          ? `Close the passenger list. ${pendingRequests} pending ${pendingRequests === 1 ? "request" : "requests"} will be declined automatically, and passengers are told the journey is set.`
          : "Close the passenger list and let your passengers know the journey is set. No new requests after this.",
    });
  }
  if (!departed && status === "confirmed") {
    options.push({
      key: "reopen",
      label: "Reopen for requests",
      busy: "Reopening…",
      Icon: RotateCcw,
      variant: "secondary",
      text: "Take requests again. The journey goes back to Published (or Full if no seat is free).",
    });
  }
  if (departed && (status === "open" || status === "full" || status === "confirmed" || status === "expired")) {
    options.push({
      key: "complete",
      label: "Mark as completed",
      busy: "Saving…",
      Icon: CircleCheck,
      variant: "primary",
      text: "The journey has taken place. It moves to everyone's history and waiting requests expire.",
    });
  }

  if (options.length === 0 && state.status !== "success") return null;

  return (
    <div className="grid gap-3">
      {state.status === "success" ? <Alert tone="success" title={state.message ?? "Status updated."} /> : null}
      {state.status === "error" ? <Alert tone="error" title={state.message ?? "Couldn't change the status."} /> : null}
      {options.map((o) => (
        <form key={o.key} action={action} className="grid gap-2">
          <input type="hidden" name="rideId" value={rideId} />
          <input type="hidden" name="action" value={o.key} />
          <p className="text-sm text-gray-700">{o.text}</p>
          <Button type="submit" variant={o.variant} loading={pending} icon={<o.Icon aria-hidden="true" className="size-4" />}>
            {pending ? o.busy : o.label}
          </Button>
        </form>
      ))}
    </div>
  );
}
