"use client";

import { useActionState, useId, useState } from "react";
import { Send } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClasses } from "@/components/ui/TextField";
import { cancelSeatAction, requestToJoinAction, withdrawFromRideAction } from "@/lib/rides/join-actions";
import { IDLE } from "@/types";

/** Send a request to join the chosen part, with an optional message to the publisher. */
export function RequestJoinForm({ rideId, from, to, seats, summary }: { rideId: string; from: number; to: number; seats: number; summary: string }) {
  const id = useId();
  const [state, action, pending] = useActionState(requestToJoinAction, IDLE);
  const [message, setMessage] = useState("");

  if (state.status === "success") {
    return <Alert tone="success" title={state.message ?? "Request sent."}>The page will show your request below.</Alert>;
  }

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="rideId" value={rideId} />
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="seats" value={seats} />
      {state.status === "error" && state.message ? <Alert tone="error" title={state.message} /> : null}
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-msg`} className="text-sm font-medium">
          Message to the publisher <span className="font-normal text-gray-500">(optional)</span>
        </label>
        <textarea
          id={`${id}-msg`}
          name="message"
          rows={2}
          maxLength={220}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="e.g. I'll wait at the bus stand"
          aria-describedby={`${id}-count`}
          className={inputClasses(Boolean(state.fieldErrors?.message), "h-auto py-2.5")}
        />
        <p id={`${id}-count`} className={message.length > 200 ? "text-right text-[13px] text-error-600" : "text-right text-[13px] text-gray-500"}>
          {message.length} / 200
        </p>
        <FieldError id={`${id}-msg-err`} message={state.fieldErrors?.message} />
      </div>
      <Button type="submit" size="lg" fullWidth loading={pending} disabled={message.length > 200} icon={<Send aria-hidden="true" className="size-4" />}>
        {pending ? "Sending…" : "Request to join"}
      </Button>
      <p className="text-center text-[13px] text-gray-500">{summary}</p>
    </form>
  );
}

/** Withdraw a pending request from the journey page. */
export function WithdrawFromRideButton({ rideId, requestId }: { rideId: string; requestId: string }) {
  const [state, action, pending] = useActionState(withdrawFromRideAction, IDLE);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="rideId" value={rideId} />
      <input type="hidden" name="requestId" value={requestId} />
      {state.status === "error" ? <p role="alert" className="text-sm text-error-600">{state.message}</p> : null}
      <Button type="submit" variant="danger-outline" loading={pending}>
        {pending ? "Withdrawing…" : "Withdraw request"}
      </Button>
    </form>
  );
}

/** Give up a confirmed seat, after confirming. */
export function CancelSeatButton({ rideId }: { rideId: string }) {
  const [state, action, pending] = useActionState(cancelSeatAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="danger-outline" onClick={() => setConfirming(true)}>
        Cancel my seat
      </Button>
    );
  }
  return (
    <form action={action} className="grid gap-2 rounded-md border border-error-600 bg-error-50 p-3">
      <input type="hidden" name="rideId" value={rideId} />
      <p className="text-sm">Give up your seat? The publisher will be notified and the seat offered to others.</p>
      {state.status === "error" ? <p role="alert" className="text-sm text-error-600">{state.message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" size="sm" loading={pending}>Yes, cancel seat</Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(false)} disabled={pending}>Keep seat</Button>
      </div>
    </form>
  );
}
