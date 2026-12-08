import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { razorpayConfig, refundPayment } from "./razorpay";

/**
 * Refund paid test-mode payments whose seat is no longer confirmed: after a passenger cancels
 * their seat, or a journey is cancelled or removed. Runs on the server only and never blocks the
 * cancellation itself; a payment that fails to refund stays "paid" and is retried next time.
 */
export async function refundCancelledSeats(rideId: string): Promise<number> {
  if (!razorpayConfig()) return 0;
  try {
    const admin = createAdminClient();
    const { data: ride } = await admin.from("rides").select("status").eq("id", rideId).maybeSingle();
    const { data: pays } = await admin
      .from("payments")
      .select("id, payment_id, participant_id, ride_participants!inner(status)")
      .eq("ride_id", rideId)
      .eq("status", "paid");
    let done = 0;
    for (const p of (pays ?? []) as unknown as { id: string; payment_id: string; ride_participants: { status: string } }[]) {
      const seatGone = ride?.status === "cancelled" || p.ride_participants?.status === "cancelled";
      if (!seatGone || !p.payment_id) continue;
      try {
        const refundId = await refundPayment(p.payment_id);
        const { error } = await admin.rpc("record_payment_refunded", { p_payment: p.id, p_refund: refundId });
        if (!error) done++;
      } catch {
        /* leave it as paid; it can be retried */
      }
    }
    return done;
  } catch {
    return 0;
  }
}
