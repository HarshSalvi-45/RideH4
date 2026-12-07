/** Turns Supabase Auth errors into clear messages for users. Never shows raw technical text. */
export function friendlyAuthError(error: { message?: string; code?: string; status?: number } | null): string {
  if (!error) return "Something went wrong. Please try again.";
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || msg.includes("invalid login credentials"))
    return "Email or password is incorrect.";
  if (code === "email_not_confirmed" || msg.includes("email not confirmed"))
    return "Please confirm your email first. Open the link we sent to your inbox, then log in.";
  if (code === "user_already_exists" || code === "email_exists" || msg.includes("already registered"))
    return "An account with this email already exists. Log in instead.";
  if (code === "weak_password" || msg.includes("password should"))
    return "That password is too weak. Use at least 8 characters with a letter and a number.";
  if (code === "same_password") return "Choose a password different from your current one.";
  if (code.startsWith("over_") || error.status === 429 || msg.includes("rate limit"))
    return "Too many attempts. Please wait a minute and try again.";
  if (code === "email_address_invalid" || (msg.includes("email address") && msg.includes("invalid")))
    return "This email address can't be used. Try a different one.";
  if (code === "signup_disabled") return "New sign-ups are turned off for this project.";
  if (msg.includes("fetch failed") || msg.includes("network"))
    return "Couldn't reach the login service. Check your internet connection and try again.";
  return "Something went wrong. Please try again.";
}
