import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Razorpay in TEST MODE only. The key id is public; the key secret stays on the server.
 * Test keys start with "rzp_test_"; live keys are refused so no real money can move.
 */
export function razorpayConfig(): { keyId: string; secret: string } | null {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? "";
  const secret = process.env.RAZORPAY_KEY_SECRET ?? "";
  if (!keyId.startsWith("rzp_test_") || secret.length < 10) return null;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return { keyId, secret };
}

export async function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  const cfg = razorpayConfig();
  if (!cfg) throw new Error("not configured");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(`${cfg.keyId}:${cfg.secret}`).toString("base64"),
    },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: receipt.slice(0, 40), notes }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`);
  const j = (await res.json()) as { id: string; amount: number };
  return j;
}

/** Razorpay's checkout signature: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
export function signatureValid(orderId: string, paymentId: string, signature: string): boolean {
  const cfg = razorpayConfig();
  if (!cfg) return false;
  const expected = createHmac("sha256", cfg.secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Full refund of a captured test-mode payment. Returns the refund id. */
export async function refundPayment(paymentId: string): Promise<string> {
  const cfg = razorpayConfig();
  if (!cfg) throw new Error("not configured");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(`${cfg.keyId}:${cfg.secret}`).toString("base64"),
    },
    body: JSON.stringify({ speed: "normal" }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Razorpay refund failed (${res.status})`);
  const j = (await res.json()) as { id: string };
  return j.id;
}
