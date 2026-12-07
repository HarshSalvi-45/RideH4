"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { ErrorView } from "@/components/feedback/ErrorView";
import { Button, ButtonLink } from "@/components/ui/Button";

/** Shown when a page throws. Keeps the header and footer. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorView
      icon={TriangleAlert}
      title="Something went wrong"
      description="This page couldn't load. Your data has not been changed. Please try again."
      actions={
        <>
          <Button onClick={reset}>Try again</Button>
          <ButtonLink href="/" variant="secondary">
            Go to homepage
          </ButtonLink>
        </>
      }
    />
  );
}
