import type { ReactNode } from "react";
import { Container } from "./Container";
import { PageHeader } from "./PageHeader";

/** Layout for text pages (Safety, Privacy, Terms, Contact). */
export function ContentPage({
  title,
  description,
  updated,
  children,
}: {
  title: string;
  description: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <Container className="pb-16">
      <PageHeader title={title} description={description} />
      <div className="max-w-[72ch] rounded-lg border border-gray-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="grid gap-6 text-gray-700 [&_h2]:font-sans [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-navy-900 [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
        {updated ? <p className="mt-8 border-t border-gray-200 pt-4 text-sm text-gray-500">Last updated {updated}</p> : null}
      </div>
    </Container>
  );
}
