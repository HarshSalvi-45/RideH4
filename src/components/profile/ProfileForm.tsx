"use client";

import { useActionState, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { useFieldErrors } from "@/components/auth/useFieldErrors";
import { normaliseMobile, validateFullName, validateMobile } from "@/lib/auth/validation";
import { updateProfile } from "@/lib/profile/actions";
import { IDLE } from "@/types";

/** Edit name and mobile. Everything else on the profile is read-only. */
export function ProfileForm({ fullName, mobile }: { fullName: string; mobile: string | null }) {
  const [state, action, pending] = useActionState(updateProfile, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const [name, setName] = useState(fullName);
  const [phone, setPhone] = useState(mobile ?? "");
  const changed = name.trim().replace(/\s+/g, " ") !== fullName || normaliseMobile(phone) !== (mobile ?? null);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const found: Record<string, string> = {};
    const n = validateFullName(name);
    if (n) found.fullName = n;
    const m = validateMobile(phone);
    if (m) found.mobile = m;
    if (Object.keys(found).length) {
      e.preventDefault();
      setErrors(found);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
      {state.status === "success" && state.message && !changed ? <Alert tone="success" title={state.message} /> : null}
      {state.status === "error" && state.message ? <Alert tone="error" title={state.message} /> : null}
      <TextField
        label="Full name"
        name="fullName"
        autoComplete="name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => setField("fullName", validateFullName(name))}
        hint="Other members see your first name and last initial, e.g. Aditi S."
        error={errors.fullName}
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
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        onBlur={() => setField("mobile", validateMobile(phone))}
        hint="Never shown to other members. Leave empty to remove it."
        error={errors.mobile}
      />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={pending} disabled={!changed && !pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        {changed && !pending ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setName(fullName);
              setPhone(mobile ?? "");
              setErrors({});
            }}
          >
            Undo changes
          </Button>
        ) : null}
      </div>
    </form>
  );
}
