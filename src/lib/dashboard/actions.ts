"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { markNotificationsRead } from "@/lib/db/notifications";
import { withdrawRequest } from "@/lib/db/rides";
import type { FormState } from "@/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Withdraw one of my pending requests. The database checks it is mine and still pending. */
export async function withdrawRequestAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const id = formData.get("requestId");
  if (typeof id !== "string" || !UUID_RE.test(id)) return { status: "error", message: "Request not found." };
  const result = await withdrawRequest(id);
  if (!result.ok) return { status: "error", message: result.error };
  revalidatePath("/dashboard");
  revalidatePath("/requests");
  return { status: "success", message: "Request withdrawn." };
}

/** Mark all my notifications as read. */
export async function markAllReadAction(_prev: FormState, _formData: FormData): Promise<FormState> {
  await requireUser("/dashboard");
  const result = await markNotificationsRead();
  if (!result.ok) return { status: "error", message: result.error };
  revalidatePath("/", "layout");
  return { status: "success", message: result.data ? "All caught up." : "Nothing new." };
}

/** Mark one of my notifications as read. The database ignores ids that aren't mine. */
export async function markNotificationReadAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/notifications");
  const id = formData.get("notificationId");
  if (typeof id !== "string" || !UUID_RE.test(id)) return { status: "error", message: "Notification not found." };
  const result = await markNotificationsRead([id]);
  if (!result.ok) return { status: "error", message: result.error };
  revalidatePath("/", "layout");
  return { status: "success", message: "Marked as read." };
}
