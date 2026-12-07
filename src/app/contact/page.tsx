import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, LifeBuoy, Mail } from "lucide-react";
import { ContentPage } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <ContentPage title="Contact" description="Questions about the RideH4 project or the demonstration.">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-md border border-gray-200 p-5">
          <BookOpen aria-hidden="true" className="size-6 text-blue-600" strokeWidth={1.75} />
          <h2 className="mt-3">About the project</h2>
          <p className="mt-1.5">
            RideH4 is a college software project. For questions about it, please speak to the project team through your
            college.
          </p>
        </div>
        <div className="rounded-md border border-gray-200 p-5">
          <LifeBuoy aria-hidden="true" className="size-6 text-blue-600" strokeWidth={1.75} />
          <h2 className="mt-3">Help with the demo</h2>
          <p className="mt-1.5">
            Read{" "}
            <Link href="/#how-it-works" className="font-semibold text-blue-600 hover:text-blue-700">
              how it works
            </Link>{" "}
            and the{" "}
            <Link href="/safety" className="font-semibold text-blue-600 hover:text-blue-700">
              safety notes
            </Link>
            .
          </p>
        </div>
      </div>
      <section>
        <h2 className="flex items-center gap-2">
          <Mail aria-hidden="true" className="size-5" strokeWidth={1.75} /> Demo support address
        </h2>
        <p className="mt-1.5">
          <strong>support@rideh4.example</strong>
        </p>
        <p className="mt-1 text-sm text-gray-500">
          This is a fictional address for the demonstration (the .example ending is reserved for examples), so messages
          to it are not delivered.
        </p>
      </section>
    </ContentPage>
  );
}
