"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CreditCard } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { confirmPaymentAction, createPaymentOrderAction } from "@/lib/payments/actions";
import { formatINR } from "@/utils/format";

const CHECKOUT = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<boolean> {
  if ((window as any).Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = CHECKOUT;
    s.onload = () => resolve(true);
    s.onerror = () => {
      s.remove();
      resolve(false);
    };
    document.body.appendChild(s);
  });
}

/** Opens Razorpay Checkout (test mode) for the passenger's agreed share. */
export function PayShareButton({ rideId, amountPaise, payerName, payerEmail, payerMobile, destination }: {
  rideId: string;
  amountPaise: number;
  payerName: string;
  payerEmail: string;
  payerMobile: string | null;
  destination: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function pay() {
    setMsg(null);
    setBusy(true);
    const [loaded, order] = await Promise.all([loadCheckout(), createPaymentOrderAction(rideId)]);
    if (!loaded) {
      setBusy(false);
      setMsg({ tone: "error", text: "Couldn't load Razorpay. Check your internet connection." });
      return;
    }
    if (!order.ok) {
      setBusy(false);
      setMsg({ tone: "error", text: order.error });
      return;
    }
    const rzp = new (window as any).Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: "INR",
      name: "RideH4 (test mode)",
      description: `Your share of the journey to ${destination}`,
      prefill: { name: payerName, email: payerEmail, ...(payerMobile ? { contact: payerMobile } : {}) },
      notes: { ride_id: rideId },
      theme: { color: "#2563eb" },
      modal: { ondismiss: () => setBusy(false) },
      handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        const done = await confirmPaymentAction(rideId, r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
        setBusy(false);
        if (done.ok) {
          setMsg({ tone: "success", text: "Payment successful (test mode). Updating…" });
          router.refresh();
          // Make sure the card shows the recorded payment even if the refresh is cached
          setTimeout(() => window.location.reload(), 1200);
        } else setMsg({ tone: "error", text: done.error });
      },
    });
    rzp.on("payment.failed", (e: any) => {
      setMsg({ tone: "error", text: e?.error?.description ? `Payment failed: ${e.error.description}` : "Payment failed." });
    });
    rzp.open();
  }

  return (
    <div className="grid gap-3">
      <Button onClick={pay} loading={busy} icon={<CreditCard aria-hidden="true" className="size-4" />}>
        Pay {formatINR(amountPaise)} (test mode)
      </Button>
      {msg ? <Alert tone={msg.tone} title={msg.text} /> : null}
    </div>
  );
}
