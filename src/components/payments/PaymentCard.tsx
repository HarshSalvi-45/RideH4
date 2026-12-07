import { CircleCheck } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import type { PaymentRow } from "@/lib/db/payments";
import { formatDate, formatINR } from "@/utils/format";
import { PayShareButton } from "./PayShareButton";

const TEST_NOTE = "Razorpay test mode: use Razorpay's test cards or test UPI. No real money moves.";

/** Passenger: pay my agreed share, or see that it's paid. */
export function PassengerPaymentCard(props: {
  rideId: string;
  configured: boolean;
  amountPaise: number;
  paid: PaymentRow | null;
  payerName: string;
  payerEmail: string;
  payerMobile: string | null;
  destination: string;
}) {
  return (
    <Card className="grid gap-3">
      <CardTitle>Payment</CardTitle>
      {props.paid ? (
        <p className="flex items-start gap-2 text-sm">
          <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-600" />
          <span>
            You paid <strong>{formatINR(props.paid.amount_paise)}</strong> on {formatDate(props.paid.paid_at ?? "")}.
            <span className="block text-xs text-gray-500">Test payment {props.paid.payment_id}</span>
          </span>
        </p>
      ) : props.configured ? (
        <>
          <p className="text-sm text-gray-600">Pay your agreed share of {formatINR(props.amountPaise)} to the driver online.</p>
          <PayShareButton
            rideId={props.rideId}
            amountPaise={props.amountPaise}
            payerName={props.payerName}
            payerEmail={props.payerEmail}
            payerMobile={props.payerMobile}
            destination={props.destination}
          />
        </>
      ) : (
        <p className="text-sm text-gray-600">Online payment isn&apos;t set up on this site yet. Settle your share with the driver directly.</p>
      )}
      <p className="text-xs text-gray-500">{TEST_NOTE}</p>
    </Card>
  );
}

/** Publisher: which passengers have paid. */
export function PublisherPaymentsCard({ payments, passengers }: {
  payments: PaymentRow[];
  passengers: { participantId: string; name: string; amountPaise: number }[];
}) {
  if (!passengers.length) return null;
  const total = payments.reduce((s, p) => s + p.amount_paise, 0);
  return (
    <Card className="grid gap-3">
      <CardTitle>Payments</CardTitle>
      <ul className="grid gap-2 text-sm">
        {passengers.map((p) => {
          const paid = payments.find((x) => x.participant_id === p.participantId);
          return (
            <li key={p.participantId} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">{p.name}</span>
              {paid ? (
                <span className="flex items-center gap-1 font-medium text-success-600">
                  <CircleCheck aria-hidden="true" className="size-4" /> Paid {formatINR(paid.amount_paise)}
                </span>
              ) : (
                <span className="text-gray-500">Not paid · {formatINR(p.amountPaise)}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-gray-200 pt-2 text-sm">
        Received online: <strong>{formatINR(total)}</strong>
      </p>
      <p className="text-xs text-gray-500">{TEST_NOTE}</p>
    </Card>
  );
}
