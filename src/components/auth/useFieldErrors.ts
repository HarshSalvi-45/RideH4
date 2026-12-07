"use client";

import { useEffect, useState } from "react";
import type { FormState } from "@/types";

/**
 * Field errors shown in a form: checked in the browser on blur and submit,
 * replaced by the server's errors after each submission.
 */
export function useFieldErrors(state: FormState) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    setErrors(state.fieldErrors ?? {});
  }, [state]);

  const setField = (name: string, message: string | undefined) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });

  return { errors, setErrors, setField };
}
