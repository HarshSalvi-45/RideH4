"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { getMyParticipation } from "@/lib/db/rides";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOrder, razorpayConfig, signatureValid } from "./razorpay";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_RE = /^[A-Za-z0-9_]{1,64}$/;

type OrderResult = { ok: true; orderId: string; amount: number; keyId: string } | { ok: false; error: string };

/** Start paying my share of a journey: creates a Razorpay test-mode order for the agreed amount. */
export async function createPaymentOrderAction(rideId: string): Promise<OrderResult> {
  const user = await requireUser("/dashboard");
  if (!UUID_RE.test(rideId)) return { ok: false, error: "Journey not found." };
  const cfg = razorpayConfig();
  if (!cfg) return { ok: false, error: "Online payment isn't set up yet." };

  // Read with the passenger's own session: Row Level Security decides what they can see
  const seat = await getMyParticipation(rideId, user.id);
  if (!seat) return { ok: false, error: "Only a confirmed passenger can pay for this journey." };
  if (seat.agreed_contribution_paise < 100) return { ok: false, error: "There is nothing to pay for this journey." };

  try {
    const order = await createOrder(seat.agreed_contribution_paise, `rideh4_${seat.id.slice(0, 30)}`, { ride_id: rideId });
    const admin = createAdminClient();
    const { error } = await admin.rpc("record_payment_order", {
      p_participant: seat.id,
      p_passenger: user.id,
      p_order: order.id,
      p_amount: seat.agreed_contribution_paise,
    });
    if (error) return { ok: false, error: error.message.includes("already paid") ? "You have already paid your share." : "Couldn't start the payment. Please try again." };
    return { ok: true, orderId: order.id, amount: seat.agreed_contribution_paise, keyId: cfg.keyId };
  } catch {
    return { ok: false, error: "Couldn't reach Razorpay. Please try again." };
  }
}

/** Confirm a payment: checks Razorpay's signature on the server before recording it. */
export async function confirmPaymentAction(
  rideId: string,
  orderId: string,
  paymentId: string,
  signature: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser("/dashboard");
  if (!UUID_RE.test(rideId) || !ID_RE.test(orderId) || !ID_RE.test(paymentId) || !/^[a-f0-9]{64}$/.test(signature)) {
    return { ok: false, error: "The payment details are not valid." };
  }
  if (!signatureValid(orderId, paymentId, signature)) return { ok: false, error: "The payment could not be verified." };
  const admin = createAdminClient();
  const { error } = await admin.rpc("record_payment_paid", { p_order: orderId, p_passenger: user.id, p_payment: paymentId });
  if (error) return { ok: false, error: "The payment could not be recorded." };
  revalidatePath(`/rides/${rideId}`);
  return { ok: true };
}
