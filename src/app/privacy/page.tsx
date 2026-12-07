import type { Metadata } from "next";
import { ContentPage } from "@/components/layout/ContentPage";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <ContentPage
      title="Privacy"
      description="What information RideH4 keeps, why, and who can see it."
      updated="5 Dec 2026"
    >
      <p>
        RideH4 is a college demonstration prototype. Please use sample accounts or made-up details, not real personal
        information.
      </p>
      <section>
        <h2>Information the app stores</h2>
        <ul>
          <li>Account details: name, email address, mobile number and a securely hashed password.</li>
          <li>Profile details you choose to add, such as a short bio and travel preferences.</li>
          <li>Journeys you publish, requests you send or receive, and the cost shares worked out for them.</li>
          <li>In-app notifications about your journeys and requests.</li>
        </ul>
      </section>
      <section>
        <h2>Who can see it</h2>
        <ul>
          <li>Other users see only your display name, profile details you add and your journeys.</li>
          <li>Your email address and mobile number are never shown to other users.</li>
          <li>The project administrator can view accounts and journeys to run the demonstration.</li>
        </ul>
      </section>
      <section>
        <h2>What RideH4 does not do</h2>
        <ul>
          <li>It does not track your location.</li>
          <li>It does not collect payment details or move money.</li>
          <li>It does not sell or share data with anyone.</li>
        </ul>
      </section>
      <section>
        <h2>Removing your data</h2>
        <p>The sample data can be reset by the administrator at any time, which removes all demonstration accounts and journeys.</p>
      </section>
    </ContentPage>
  );
}
