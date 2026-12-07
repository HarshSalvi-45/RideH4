"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { FormState } from "@/types";
import { friendlyAuthError } from "./errors";
import {
  normaliseMobile,
  safeNext,
  validateEmail,
  validateLogin,
  validateNewPassword,
  validateRegister,
} from "./validation";

const NOT_CONFIGURED: FormState = {
  status: "error",
  message: "Supabase isn't connected yet. Add your project keys to .env.local (see documentation/04-authentication.md).",
};

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

/** This site's address, for links in emails. */
async function siteUrl(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  return (origin || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/* ----------------------------- Log in ----------------------------- */
export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const email = str(formData, "email").trim().toLowerCase();
  const password = str(formData, "password");
  const next = safeNext(str(formData, "next")) ?? "/dashboard";

  const fieldErrors = validateLogin({ email, password });
  if (Object.keys(fieldErrors).length) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { status: "error", message: friendlyAuthError(error) };

  // Account status is checked on the server, from the database
  const { data: profile } = await supabase.from("profiles").select("status").eq("id", data.user.id).maybeSingle();
  if (!profile) {
    await supabase.auth.signOut();
    return { status: "error", message: "Your account profile is missing. Ask the administrator to check the database setup." };
  }
  if (profile.status !== "active") {
    await supabase.auth.signOut();
    return { status: "error", message: "This account has been suspended. Contact the administrator." };
  }

  revalidatePath("/", "layout");
  redirect(next);
}

/* ----------------------------- Register ----------------------------- */
export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const input = {
    fullName: str(formData, "fullName").trim().replace(/\s+/g, " "),
    email: str(formData, "email").trim().toLowerCase(),
    mobile: str(formData, "mobile"),
    password: str(formData, "password"),
    confirmPassword: str(formData, "confirmPassword"),
    acceptTerms: formData.get("acceptTerms") === "on",
  };
  const fieldErrors = validateRegister(input);
  if (Object.keys(fieldErrors).length) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      emailRedirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent("/dashboard?welcome=1")}`,
      // Only the name and mobile are sent. The role is never sent: the database always sets "member".
      data: { full_name: input.fullName, mobile: normaliseMobile(input.mobile) },
    },
  });
  if (error) return { status: "error", message: friendlyAuthError(error), fieldErrors: error.code === "user_already_exists" ? { email: "Already registered." } : undefined };

  // With email confirmation on, Supabase hides whether the email exists: an empty identity list means it does
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return {
      status: "error",
      message: "An account with this email already exists. Log in instead.",
      fieldErrors: { email: "Already registered." },
    };
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/dashboard?welcome=1");
  }
  return {
    status: "success",
    message: `Account created. We've sent a confirmation link to ${input.email}. Open it to activate your account, then log in.`,
  };
}

/* ----------------------------- Log out ----------------------------- */
export async function signOut(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/login?signedout=1");
}

/* ----------------------------- Forgot password ----------------------------- */
export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const email = str(formData, "email").trim().toLowerCase();
  const emailError = validateEmail(email);
  if (emailError) return { status: "error", message: "Please fix the highlighted field.", fieldErrors: { email: emailError } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });
  // Rate limits are worth showing; anything else gets the same answer so no one can test which emails exist
  if (error && (error.status === 429 || (error.code ?? "").startsWith("over_"))) {
    return { status: "error", message: friendlyAuthError(error) };
  }
  return {
    status: "success",
    message: `If an account exists for ${email}, a link to reset the password is on its way. It may take a few minutes and can land in spam.`,
  };
}

/* ----------------------------- Set a new password ----------------------------- */
export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;
  const password = str(formData, "password");
  const confirm = str(formData, "confirmPassword");
  const fieldErrors = validateNewPassword(password, confirm);
  if (Object.keys(fieldErrors).length) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Your reset link has expired. Request a new one from the Forgot password page." };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { status: "error", message: friendlyAuthError(error) };

  revalidatePath("/", "layout");
  redirect("/dashboard?passwordUpdated=1");
}
