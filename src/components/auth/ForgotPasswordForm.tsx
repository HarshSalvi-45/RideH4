"use client";

import { useActionState, useState, type FormEvent } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { requestPasswordReset } from "@/lib/auth/actions";
import { validateEmail } from "@/lib/auth/validation";
import { IDLE } from "@/types";
import { useFieldErrors } from "./useFieldErrors";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const [email, setEmail] = useState("");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const err = validateEmail(email);
    if (err) {
      e.preventDefault();
      setErrors({ email: err });
    }
  }

  if (state.status === "success") {
    return (
      <div className="grid justify-items-center gap-3 py-4 text-center">
        <MailCheck aria-hidden="true" className="size-12 text-success-600" strokeWidth={1.5} />
        <h2 className="font-sans text-lg font-semibold">Check your email</h2>
        <p className="max-w-[42ch] text-gray-700" role="status">
          {state.message}
        </p>
        <Link href="/login" className="mt-2 font-semibold text-blue-600 hover:text-blue-700">
          Back to log in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
      {state.status === "error" && state.message ? <Alert tone="error" title={state.message} /> : null}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        onBlur={() => email && setField("email", validateEmail(email))}
        error={errors.email}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm">
        <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-700">
          Back to log in
        </Link>
      </p>
    </form>
  );
}
