"use client";

import { useActionState, useId, useState } from "react";
import { useFieldErrors } from "@/components/auth/useFieldErrors";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClasses } from "@/components/ui/TextField";
import { moderateAction } from "@/lib/admin/actions";
import type { ModerationKind } from "@/lib/db/admin";
import { IDLE } from "@/types";

type Props = {
  kind: ModerationKind;
  targetId: string;
  label: string;
  confirmTitle: string;
  confirmText: string;
  danger?: boolean;
};

/** Two-step administrator action: reveal a confirmation that needs a reason, then submit. */
export function ModerateForm({ kind, targetId, label, confirmTitle, confirmText, danger = true }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(moderateAction, IDLE);
  const { errors } = useFieldErrors(state);

  if (state.status === "success") {
    return <p className="text-sm font-semibold text-success-600" role="status">{state.message}</p>;
  }

  if (!open) {
    return (
      <Button size="sm" variant={danger ? "danger-outline" : "secondary"} onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }

  return (
    <form action={action} className="grid gap-2 rounded-md border border-error-600 bg-error-50 p-3 text-left">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="targetId" value={targetId} />
      <p className="text-sm font-semibold">{confirmTitle}</p>
      <p className="text-sm text-gray-700">{confirmText}</p>
      {state.status === "error" && state.message && !errors.reason ? <Alert tone="error" title={state.message} /> : null}
      <label htmlFor={`${id}-reason`} className="text-sm font-medium">
        Reason (kept in the admin log)
      </label>
      <input
        id={`${id}-reason`}
        name="reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={200}
        placeholder="e.g. Inappropriate language"
        aria-invalid={errors.reason ? true : undefined}
        aria-describedby={errors.reason ? `${id}-reason-err` : undefined}
        className={inputClasses(Boolean(errors.reason))}
      />
      <FieldError id={`${id}-reason-err`} message={errors.reason} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant={danger ? "danger" : "primary"} loading={pending} disabled={reason.trim().length < 3}>
          {pending ? "Saving…" : "Confirm"}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
          Back
        </Button>
      </div>
    </form>
  );
}
