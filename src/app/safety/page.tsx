import type { Metadata } from "next";
import { ContentPage } from "@/components/layout/ContentPage";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = { title: "Safety" };

export default function SafetyPage() {
  return (
    <ContentPage
      title="Safety"
      description="How RideH4 keeps the demonstration safe, and what a real service would need."
      updated="5 Dec 2026"
    >
      <Alert tone="info" title="RideH4 is a demonstration only">
        Do not use RideH4 to arrange real trips. All users and journeys are fictional, and no one is verified.
      </Alert>
      <section>
        <h2>In this prototype</h2>
        <ul>
          <li>Only display names are shown. Phone numbers and email addresses are never visible to other users.</li>
          <li>Publishers choose who joins. No one is added to a journey without the publisher accepting.</li>
          <li>Seats are reserved stretch by stretch, so a journey can never be overbooked.</li>
          <li>Payments are simulated. No money is collected or moved.</li>
          <li>There is no live location tracking.</li>
        </ul>
      </section>
      <section>
        <h2>What a real service would add</h2>
        <ul>
          <li>Identity checks for every user, and licence and vehicle checks for drivers.</li>
          <li>Ratings and reports reviewed by a support team.</li>
          <li>Trip sharing with trusted contacts, and an emergency button linked to local services.</li>
          <li>Secure payments through a licensed payment provider.</li>
        </ul>
      </section>
      <section>
        <h2>In an emergency</h2>
        <p>
          In India, call <strong>112</strong> for police, fire or ambulance. RideH4 does not contact emergency services.
        </p>
      </section>
    </ContentPage>
  );
}
