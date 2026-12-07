"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { markAllReadAction, markNotificationReadAction, withdrawRequestAction } from "@/lib/dashboard/actions";
import { IDLE } from "@/types";

/** Withdraw a pending request, with inline result message. */
export function WithdrawRequestButton({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(withdrawRequestAction, IDLE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" variant="danger-outline" size="sm" loading={pending}>
        {pending ? "Withdrawing…" : "Withdraw request"}
      </Button>
      {state.status === "error" ? (
        <p role="alert" className="text-sm text-error-600">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

/** Mark all notifications read. */
export function MarkAllReadButton() {
  const [state, action, pending] = useActionState(markAllReadAction, IDLE);
  return (
    <form action={action} className="flex items-center gap-2">
      {state.status === "error" ? (
        <span role="alert" className="text-sm text-error-600">
          {state.message}
        </span>
      ) : null}
      <Button type="submit" variant="ghost" size="sm" loading={pending}>
        Mark all read
      </Button>
    </form>
  );
}

/** Mark a single notification as read. */
export function MarkReadButton({ notificationId }: { notificationId: string }) {
  const [state, action, pending] = useActionState(markNotificationReadAction, IDLE);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="notificationId" value={notificationId} />
      <Button type="submit" variant="ghost" size="sm" loading={pending}>
        Mark as read
      </Button>
      {state.status === "error" ? (
        <span role="alert" className="text-sm text-error-600">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
