"use client";

import { useActionState, useState, type FormEvent } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { signIn } from "@/lib/auth/actions";
import { SAMPLE_ACCOUNTS, SAMPLE_PASSWORD } from "@/lib/auth/sample-accounts";
import { validateEmail, validateLogin } from "@/lib/auth/validation";
import { IDLE } from "@/types";
import { PasswordField } from "./PasswordField";
import { useFieldErrors } from "./useFieldErrors";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const found = validateLogin({ email, password });
    if (Object.keys(found).length) {
      e.preventDefault();
      setErrors(found);
    }
  }

  function fillSample(sampleEmail: string) {
    setEmail(sampleEmail);
    setPassword(SAMPLE_PASSWORD);
    setErrors({});
  }

  return (
    <div className="grid gap-6">
      <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
        {state.status === "error" && state.message ? <Alert tone="error" title={state.message} /> : null}
        <input type="hidden" name="next" value={next ?? ""} />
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
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          labelAction={
            <Link href="/forgot-password" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
              Forgot password?
            </Link>
          }
        />
        <Button type="submit" size="lg" fullWidth loading={pending}>
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </form>

      <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
        <p className="text-sm font-semibold">Sample accounts</p>
        <p className="mt-0.5 text-[13px] text-gray-700">Fictional demo members. Tap one to fill the form, then log in.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SAMPLE_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              onClick={() => fillSample(a.email)}
              className="flex min-h-11 items-center gap-3 rounded-md border border-gray-200 bg-white px-3 py-2 text-left hover:border-blue-500"
            >
              <UserRound aria-hidden="true" className="size-5 shrink-0 text-blue-600" strokeWidth={1.75} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{a.label}</span>
                <span className="block truncate text-xs text-gray-500">{a.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="text-center text-sm text-gray-700">
        New here?{" "}
        <Link href="/register" className="font-semibold text-blue-600 hover:text-blue-700">
          Create an account
        </Link>
      </p>
    </div>
  );
}
