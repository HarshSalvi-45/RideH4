"use client";

import { useActionState } from "react";
import { CircleCheck, Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClasses } from "@/components/ui/TextField";
import { verifyBoardingAction } from "@/lib/rides/trust-actions";
import { IDLE } from "@/types";

/** Driver: enter one passenger's ride OTP. */
export function BoardingCheck({ rideId, participantId, name, part, boardedAt, locked }: {
  rideId: string;
  participantId: string;
  name: string;
  part: string;
  boardedAt: string | null;
  locked: boolean;
}) {
  const [state, action, pending] = useActionState(verifyBoardingAction, IDLE);
  const boarded = Boolean(boardedAt) || state.status === "success";
  return (
    <li className="grid gap-2 border-t border-gray-200 pt-3 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{name}</p>
          <p className="text-[13px] text-gray-500">{part}</p>
        </div>
        {boarded ? (
          <span className="flex items-center gap-1 text-sm font-medium text-success-600">
            <CircleCheck aria-hidden="true" className="size-4" /> On board
          </span>
        ) : locked ? (
          <span className="flex items-center gap-1 text-sm text-error-600">
            <Lock aria-hidden="true" className="size-4" /> Locked after 5 wrong codes
          </span>
        ) : null}
      </div>
      {!boarded && !locked ? (
        <form action={action} className="flex gap-2">
          <input type="hidden" name="rideId" value={rideId} />
          <input type="hidden" name="participantId" value={participantId} />
          <label className="sr-only" htmlFor={`otp-${participantId}`}>
            Ride OTP from {name}
          </label>
          <input
            id={`otp-${participantId}`}
            name="code"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            autoComplete="off"
            placeholder="4-digit OTP"
            aria-invalid={state.status === "error" ? true : undefined}
            className={inputClasses(state.status === "error", "h-11 w-36 text-center tracking-[0.3em] tabular-nums")}
          />
          <Button type="submit" variant="secondary" loading={pending}>
            Verify
          </Button>
        </form>
      ) : null}
      {state.status === "error" && state.message ? <p className="text-sm text-error-600">{state.message}</p> : null}
    </li>
  );
}
