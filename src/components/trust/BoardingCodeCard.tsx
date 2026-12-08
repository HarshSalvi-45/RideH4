import { CircleCheck, KeyRound } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { formatRelative } from "@/utils/format";

/** Passenger: the ride OTP to tell the driver when getting in (like the ride apps). */
export function BoardingCodeCard({ code, boardedAt }: { code: string; boardedAt: string | null }) {
  return (
    <Card className="grid gap-3">
      <CardTitle>Ride OTP</CardTitle>
      {boardedAt ? (
        <p className="flex items-center gap-2 text-sm font-medium text-success-600">
          <CircleCheck aria-hidden="true" className="size-5" /> You&apos;re on board (confirmed {formatRelative(boardedAt)}).
        </p>
      ) : (
        <>
          <div className="flex items-center gap-4">
            <KeyRound aria-hidden="true" className="size-6 text-blue-600" />
            <p className="font-display text-4xl font-bold tracking-[0.35em] tabular-nums" aria-label={`Your ride OTP is ${code.split("").join(" ")}`}>
              {code}
            </p>
          </div>
          <p className="text-sm text-gray-600">
            Tell this code to the driver when you get in. Only share it in person, in the car. Never share it on the phone or in chat.
          </p>
        </>
      )}
    </Card>
  );
}
