"use client";

import { useActionState, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { updatePassword } from "@/lib/auth/actions";
import { PASSWORD_RULES, validateNewPassword, validatePassword } from "@/lib/auth/validation";
import { IDLE } from "@/types";
import { PasswordField } from "./PasswordField";
import { useFieldErrors } from "./useFieldErrors";

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const found = validateNewPassword(password, confirm);
    if (Object.keys(found).length) {
      e.preventDefault();
      setErrors(found);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
      {state.status === "error" && state.message ? <Alert tone="error" title={state.message} /> : null}
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        onBlur={() => password && setField("password", validatePassword(password))}
        hint={PASSWORD_RULES}
        error={errors.password}
      />
      <PasswordField
        label="Confirm new password"
        name="confirmPassword"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirmPassword}
      />
      <Button type="submit" size="lg" fullWidth loading={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
