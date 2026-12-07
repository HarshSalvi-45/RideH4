/**
 * RideH4 · Part 14 · Equal cost splitting (demonstration rule).
 *
 *   Estimated contribution per participant = estimated total cost ÷ confirmed participants
 *
 * Money is held in integer paise, so there are no floating-point errors. The division is rounded
 * DOWN to the paise; the few paise left over (always fewer than the number of participants) stay
 * with the publisher. That way no passenger is ever asked for more than the equal share, and the
 * shares always add up exactly to the total.
 *
 * These are estimates only. RideH4 does not collect or transfer money.
 * The database function public.ride_cost_split() applies the same rule to live bookings.
 * This file has no imports so it runs in the browser, on the server and in plain Node tests.
 */

export type CostSplit = {
  totalPaise: number;
  participants: number;
  /** Equal share, rounded down to the paise. */
  perParticipantPaise: number;
  /** Paise left after rounding down (0 … participants − 1), included in the publisher's share. */
  remainderPaise: number;
  /** perParticipant + remainder. */
  publisherPaise: number;
};

export type CostSplitResult = { ok: true; split: CostSplit } | { ok: false; reason: string };

export function splitEqually(totalPaise: number, participants: number): CostSplitResult {
  if (!Number.isInteger(totalPaise) || totalPaise < 0) {
    return { ok: false, reason: "The estimated cost must be a whole number of paise, zero or more." };
  }
  if (!Number.isInteger(participants) || participants <= 0) {
    return { ok: false, reason: "There is nobody to share the cost with yet." };
  }
  const perParticipantPaise = Math.floor(totalPaise / participants);
  const remainderPaise = totalPaise - perParticipantPaise * participants;
  return {
    ok: true,
    split: {
      totalPaise,
      participants,
      perParticipantPaise,
      remainderPaise,
      publisherPaise: perParticipantPaise + remainderPaise,
    },
  };
}

/** Confirmed participants = the publisher + one per confirmed passenger seat. */
export function confirmedParticipants(confirmedPassengerSeats: number): number {
  return 1 + Math.max(0, Math.floor(confirmedPassengerSeats || 0));
}
