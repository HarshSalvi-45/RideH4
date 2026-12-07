import { MapPinOff } from "lucide-react";
import { ErrorView } from "@/components/feedback/ErrorView";
import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <ErrorView
      icon={MapPinOff}
      code="404"
      title="This page isn't on our route"
      description="The page may have moved, or it hasn't been built yet in this prototype."
      actions={<ButtonLink href="/">Go to homepage</ButtonLink>}
    />
  );
}
