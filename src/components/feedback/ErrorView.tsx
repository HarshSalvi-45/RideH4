import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Container } from "@/components/layout/Container";

/** Full-page message for errors and missing pages (design system section 8). */
export function ErrorView({
  icon: Icon,
  code,
  title,
  description,
  actions,
}: {
  icon: LucideIcon;
  code?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <Container className="grid min-h-[60vh] place-items-center py-16">
      <div className="grid max-w-md justify-items-center gap-3 text-center">
        <Icon aria-hidden="true" className="size-12 text-gray-500" strokeWidth={1.5} />
        {code ? <p className="text-sm font-semibold text-gray-500">{code}</p> : null}
        <h1 className="text-2xl font-bold lg:text-3xl">{title}</h1>
        <p className="text-gray-500">{description}</p>
        {actions ? <div className="mt-4 flex flex-wrap justify-center gap-3">{actions}</div> : null}
      </div>
    </Container>
  );
}
