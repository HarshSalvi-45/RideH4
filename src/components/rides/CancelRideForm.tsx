"use client";

import { useActionState, useId, useState } from "react";
import { Ban } from "lucide-react";
import { useFieldErrors } from "@/components/auth/useFieldErrors";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClasses } from "@/components/ui/TextField";
import { cancelRideAction } from "@/lib/rides/actions";
import { IDLE } from "@/types";

/** Two-step cancel: first reveal a confirmation with a required reason. */
export function CancelRideForm({ rideId, affected }: { rideId: string; affected: number }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(cancelRideAction, IDLE);
  const { errors } = useFieldErrors(state);

  if (!open) {
    return (
      <Button variant="danger-outline" onClick={() => setOpen(true)} icon={<Ban aria-hidden="true" className="size-4" />}>
        Cancel journey
      </Button>
    );
  }

  return (
    <form action={action} className="grid gap-3 rounded-md border border-error-600 bg-error-50 p-4">
      <input type="hidden" name="rideId" value={rideId} />
      <p className="font-semibold">Cancel this journey?</p>
      <p className="text-sm text-gray-700">
        {affected > 0
          ? `${affected} ${affected === 1 ? "person" : "people"} with a request or seat will be notified and released.`
          : "No one has requested a seat yet."}{" "}
        This can't be undone.
      </p>
      {state.status === "error" && state.message && !errors.reason ? <Alert tone="error" title={state.message} /> : null}
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-reason`} className="text-sm font-medium">
          Reason (shown to passengers)
        </label>
        <input
          id={`${id}-reason`}
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={200}
          placeholder="e.g. Car needs repairs"
          aria-invalid={errors.reason ? true : undefined}
          aria-describedby={errors.reason ? `${id}-reason-err` : undefined}
          className={inputClasses(Boolean(errors.reason))}
        />
        <FieldError id={`${id}-reason-err`} message={errors.reason} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" loading={pending} disabled={reason.trim().length < 3}>
          {pending ? "Cancelling…" : "Yes, cancel journey"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
          Keep journey
        </Button>
      </div>
    </form>
  );
}
