import type { Metadata } from "next";
import { ContentPage } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <ContentPage
      title="Terms of use"
      description="The rules for using the RideH4 demonstration."
      updated="5 Dec 2026"
    >
      <section>
        <h2>1. A demonstration, not a service</h2>
        <p>
          RideH4 is a college software project built to demonstrate route-based ride sharing and cost splitting. It is
          not a transport, taxi or booking service.
        </p>
      </section>
      <section>
        <h2>2. No real trips</h2>
        <p>
          Journeys, users and requests are fictional. You agree not to use RideH4 to arrange real journeys or meet
          people.
        </p>
      </section>
      <section>
        <h2>3. Simulated money</h2>
        <p>
          Cost shares are calculations for demonstration. Any &quot;paid&quot; status is simulated. No payment is taken
          or owed.
        </p>
      </section>
      <section>
        <h2>4. Your account</h2>
        <p>
          Use made-up details. Keep your password private. The administrator may suspend accounts or remove content
          that misuses the demonstration.
        </p>
      </section>
      <section>
        <h2>5. Distances and times</h2>
        <p>Distances and times are approximate sample values and may not match real roads or traffic.</p>
      </section>
      <section>
        <h2>6. Changes</h2>
        <p>The project may change these terms, reset sample data or change features at any time during development.</p>
      </section>
    </ContentPage>
  );
}
