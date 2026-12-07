import "server-only";
import { createClient } from "@/lib/supabase/server";

export type PaymentRow = {
  id: string;
  participant_id: string;
  passenger_id: string;
  amount_paise: number;
  payment_id: string | null;
  status: "created" | "paid";
  paid_at: string | null;
};

/** Paid payments for a journey that the caller may see (Row Level Security decides). */
export async function getRidePayments(rideId: string): Promise<PaymentRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("payments")
      .select("id, participant_id, passenger_id, amount_paise, payment_id, status, paid_at")
      .eq("ride_id", rideId)
      .eq("status", "paid")
      .order("paid_at", { ascending: true });
    return error || !data ? [] : (data as PaymentRow[]);
  } catch {
    return [];
  }
}
