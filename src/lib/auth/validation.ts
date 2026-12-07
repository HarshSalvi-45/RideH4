/**
 * Form validation shared by the browser (instant feedback) and the server (the real check).
 * The server always validates again; browser checks are only for convenience.
 */

export type FieldErrors = Record<string, string>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Letters (Latin, accented, Devanagari), spaces, dots, apostrophes and hyphens
const NAME_RE = /^[A-Za-zÀ-ɏऀ-ॿ][A-Za-zÀ-ɏऀ-ॿ .'-]*$/;

export const PASSWORD_RULES = "At least 8 characters, with at least one letter and one number.";

export function validateEmail(value: string): string | undefined {
  const v = value.trim();
  if (!v) return "Enter your email address.";
  if (v.length > 254 || !EMAIL_RE.test(v)) return "Enter a valid email address, like name@example.com.";
}

export function validatePassword(value: string): string | undefined {
  if (!value) return "Enter a password.";
  if (value.length < 8) return "Use at least 8 characters.";
  if (value.length > 72) return "Use 72 characters or fewer.";
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return "Include at least one letter and one number.";
}

export function validateFullName(value: string): string | undefined {
  const v = value.trim();
  if (!v) return "Enter your full name.";
  if (v.length < 2) return "Enter at least 2 characters.";
  if (v.length > 80) return "Use 80 characters or fewer.";
  if (!NAME_RE.test(v)) return "Use letters, spaces, dots, apostrophes or hyphens only.";
}

/** Returns a 10-digit Indian mobile number, or null if empty. Throws nothing. */
export function normaliseMobile(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits || null;
}

export function validateMobile(value: string): string | undefined {
  const m = normaliseMobile(value);
  if (m === null) return undefined; // optional
  if (!/^[6-9]\d{9}$/.test(m)) return "Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.";
}

export type LoginInput = { email: string; password: string };
export function validateLogin(input: LoginInput): FieldErrors {
  const errors: FieldErrors = {};
  const e = validateEmail(input.email);
  if (e) errors.email = e;
  if (!input.password) errors.password = "Enter your password.";
  return errors;
}

export type RegisterInput = {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
};
export function validateRegister(input: RegisterInput): FieldErrors {
  const errors: FieldErrors = {};
  const checks: [keyof RegisterInput, string | undefined][] = [
    ["fullName", validateFullName(input.fullName)],
    ["email", validateEmail(input.email)],
    ["mobile", validateMobile(input.mobile)],
    ["password", validatePassword(input.password)],
  ];
  for (const [k, msg] of checks) if (msg) errors[k] = msg;
  if (!input.confirmPassword) errors.confirmPassword = "Enter your password again.";
  else if (input.password !== input.confirmPassword) errors.confirmPassword = "The passwords don't match.";
  if (!input.acceptTerms) errors.acceptTerms = "Please agree to the demo terms to continue.";
  return errors;
}

export function validateNewPassword(password: string, confirm: string): FieldErrors {
  const errors: FieldErrors = {};
  const p = validatePassword(password);
  if (p) errors.password = p;
  if (!confirm) errors.confirmPassword = "Enter your new password again.";
  else if (password !== confirm) errors.confirmPassword = "The passwords don't match.";
  return errors;
}

/**
 * Only allows redirects to a path on this site (prevents open redirects
 * such as ?next=https://evil.example or ?next=//evil.example).
 */
export function safeNext(value: string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  return value;
}
