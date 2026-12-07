"use client";

import { useActionState, useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { respondToRequestAction } from "@/lib/rides/join-actions";
import { IDLE } from "@/types";

/**
 * Accept / Decline buttons for one pending request, with an optional short note to the passenger.
 * The server action and the database function decide whether the user may respond.
 */
export function RespondForm({
  rideId,
  requestId,
  passengerName,
  seatsAvailable = true,
  shortOn,
}: {
  rideId: string;
  requestId: string;
  passengerName: string;
  seatsAvailable?: boolean;
  shortOn?: string | null;
}) {
  const [state, action, pending] = useActionState(respondToRequestAction, IDLE);
  const [choice, setChoice] = useState<"accept" | "decline" | null>(null);
  const noteId = `note-${requestId}`;

  if (state.status === "success") {
    return (
      <p role="status" className="text-sm font-medium text-success-600">
        {state.message}
      </p>
    );
  }

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="rideId" value={rideId} />
      <input type="hidden" name="requestId" value={requestId} />

      {!seatsAvailable ? (
        <p className="rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-600">
          Not enough seats left{shortOn ? ` on ${shortOn}` : ""} to accept this request. You can still decline it.
        </p>
      ) : null}

      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-blue-600">Add a note for {passengerName} (optional)</summary>
        <label htmlFor={noteId} className="sr-only">
          Note for {passengerName}
        </label>
        <textarea
          id={noteId}
          name="note"
          maxLength={200}
          rows={2}
          placeholder="For example: I'll pick you up at the main bus stand."
          aria-invalid={state.fieldErrors?.note ? true : undefined}
          className="mt-2 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-[15px] placeholder:text-gray-500 focus:border-blue-600 focus:outline-2 focus:outline-blue-200"
        />
        <p className="text-xs text-gray-500">Up to 200 characters. The passenger sees it with your answer.</p>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          name="decision"
          value="accept"
          size="sm"
          disabled={!seatsAvailable || pending}
          loading={pending && choice === "accept"}
          onClick={() => setChoice("accept")}
          icon={<Check aria-hidden="true" className="size-4" />}
        >
          {pending && choice === "accept" ? "Accepting…" : "Accept"}
        </Button>
        <Button
          type="submit"
          name="decision"
          value="decline"
          size="sm"
          variant="danger-outline"
          disabled={pending}
          loading={pending && choice === "decline"}
          onClick={() => setChoice("decline")}
          icon={<X aria-hidden="true" className="size-4" />}
        >
          {pending && choice === "decline" ? "Declining…" : "Decline"}
        </Button>
        {state.status === "error" ? (
          <p role="alert" className="text-sm text-error-600">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
