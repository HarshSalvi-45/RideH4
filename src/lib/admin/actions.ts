"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { runModeration, type ModerationKind } from "@/lib/db/admin";
import { refundCancelledSeats } from "@/lib/payments/refunds";
import type { FormState } from "@/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS: ModerationKind[] = ["suspend", "reactivate", "remove_journey", "clear_description", "clear_message"];
const DONE: Record<ModerationKind, string> = {
  suspend: "Account suspended.",
  reactivate: "Account reactivated.",
  remove_journey: "Journey removed. The publisher and passengers were notified.",
  clear_description: "Description removed. The publisher was notified.",
  clear_message: "Message removed.",
};

/**
 * Administrator moderation (Part 17). Checked twice on the server: requireAdmin() reads the role
 * from the database, then the admin_* database function checks is_admin() again and logs the
 * action. Only the kind, the target id and the reason come from the browser.
 */
export async function moderateAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin("/admin");
  const kind = String(formData.get("kind") ?? "") as ModerationKind;
  const targetId = String(formData.get("targetId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!KINDS.includes(kind) || !UUID_RE.test(targetId)) return { status: "error", message: "That action isn't available." };
  if (reason.length < 3) return { status: "error", message: "Please give a short reason.", fieldErrors: { reason: "Give a short reason (at least 3 characters)." } };
  if (reason.length > 200) return { status: "error", message: "Please shorten the reason.", fieldErrors: { reason: "Use 200 characters or fewer." } };

  const result = await runModeration(kind, targetId, reason);
  if (!result.ok) return { status: "error", message: result.error };
  if (kind === "remove_journey") await refundCancelledSeats(targetId);

  revalidatePath("/admin");
  return { status: "success", message: DONE[kind] };
}
