"use client";

import { useActionState, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FieldError, TextField } from "@/components/ui/TextField";
import { signUp } from "@/lib/auth/actions";
import {
  PASSWORD_RULES,
  validateEmail,
  validateFullName,
  validateMobile,
  validatePassword,
  validateRegister,
} from "@/lib/auth/validation";
import { IDLE } from "@/types";
import { PasswordField } from "./PasswordField";
import { useFieldErrors } from "./useFieldErrors";

export function RegisterForm() {
  const [state, action, pending] = useActionState(signUp, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const [v, setV] = useState({ fullName: "", email: "", mobile: "", password: "", confirmPassword: "", acceptTerms: false });
  const set = (k: keyof typeof v) => (e: ChangeEvent<HTMLInputElement>) =>
    setV((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const found = validateRegister(v);
    if (Object.keys(found).length) {
      e.preventDefault();
      setErrors(found);
    }
  }

  if (state.status === "success") {
    return (
      <div className="grid justify-items-center gap-3 py-4 text-center">
        <MailCheck aria-hidden="true" className="size-12 text-success-600" strokeWidth={1.5} />
        <h2 className="font-sans text-lg font-semibold">Check your email</h2>
        <p className="max-w-[40ch] text-gray-700" role="status">
          {state.message}
        </p>
        <Link href="/login" className="mt-2 font-semibold text-blue-600 hover:text-blue-700">
          Go to log in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
      {state.status === "error" && state.message ? (
        <Alert
          tone="error"
          title={state.message}
          action={
            errors.email === "Already registered." ? (
              <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700">
                Go to log in
              </Link>
            ) : undefined
          }
        />
      ) : null}
      <TextField
        label="Full name"
        name="fullName"
        autoComplete="name"
        required
        value={v.fullName}
        onChange={set("fullName")}
        onBlur={() => v.fullName && setField("fullName", validateFullName(v.fullName))}
        error={errors.fullName}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={v.email}
        onChange={set("email")}
        onBlur={() => v.email && setField("email", validateEmail(v.email))}
        error={errors.email}
      />
      <TextField
        label="Mobile number"
        optional
        prefix="+91"
        name="mobile"
        type="tel"
        autoComplete="tel-national"
        inputMode="numeric"
        maxLength={14}
        value={v.mobile}
        onChange={set("mobile")}
        onBlur={() => setField("mobile", validateMobile(v.mobile))}
        hint="Never shown to other users."
        error={errors.mobile}
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        required
        value={v.password}
        onChange={set("password")}
        onBlur={() => v.password && setField("password", validatePassword(v.password))}
        hint={PASSWORD_RULES}
        error={errors.password}
      />
      <PasswordField
        label="Confirm password"
        name="confirmPassword"
        autoComplete="new-password"
        required
        value={v.confirmPassword}
        onChange={set("confirmPassword")}
        onBlur={() =>
          v.confirmPassword && setField("confirmPassword", v.confirmPassword === v.password ? undefined : "The passwords don't match.")
        }
        error={errors.confirmPassword}
      />
      <div className="grid gap-1.5">
        <label className="flex items-start gap-3 text-[15px] text-gray-700">
          <input
            type="checkbox"
            name="acceptTerms"
            checked={v.acceptTerms}
            onChange={set("acceptTerms")}
            aria-invalid={errors.acceptTerms ? true : undefined}
            aria-describedby={errors.acceptTerms ? "terms-err" : undefined}
            className="mt-0.5 size-5 shrink-0 accent-blue-600"
          />
          <span>
            I understand RideH4 is a demonstration and agree to the{" "}
            <Link href="/terms" className="font-semibold text-blue-600 hover:text-blue-700" target="_blank">
              demo terms
            </Link>
            .
          </span>
        </label>
        <FieldError id="terms-err" message={errors.acceptTerms} />
      </div>
      <Button type="submit" size="lg" fullWidth loading={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-gray-700">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700">
          Log in
        </Link>
      </p>
    </form>
  );
}
