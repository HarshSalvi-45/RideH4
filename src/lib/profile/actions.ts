"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { normaliseMobile, validateFullName, validateMobile } from "@/lib/auth/validation";
import { friendlyDbError } from "@/lib/db/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/types";

/**
 * Update my name and mobile number.
 * Only these two columns can be changed: the database grants update on
 * (full_name, mobile) only, and Row Level Security limits it to my own row.
 * Email, role and status cannot be changed from here.
 */
export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const { id } = await requireUser("/profile");
  const fullName = String(formData.get("fullName") ?? "").trim().replace(/\s+/g, " ");
  const mobileRaw = String(formData.get("mobile") ?? "");

  const fieldErrors: Record<string, string> = {};
  const nameErr = validateFullName(fullName);
  if (nameErr) fieldErrors.fullName = nameErr;
  const mobileErr = validateMobile(mobileRaw);
  if (mobileErr) fieldErrors.mobile = mobileErr;
  if (Object.keys(fieldErrors).length) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, mobile: normaliseMobile(mobileRaw) })
    .eq("id", id)
    .select("id");
  if (error) return { status: "error", message: friendlyDbError(error) };
  if (!data || data.length === 0) return { status: "error", message: "Your profile couldn't be updated. Please log in again." };

  revalidatePath("/", "layout");
  return { status: "success", message: "Your profile has been saved." };
}
