import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { PageHeader } from "@/components/layout/PageHeader";
import { PublishForm } from "@/components/rides/PublishForm";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Publish a ride" };

export default async function PublishPage() {
  // Publishing needs an account (requirements FR-J1)
  await requireUser("/publish");
  return (
    <Container className="pb-16">
      <PageHeader
        title="Publish a ride"
        description="Offer empty seats on a journey you're already making. It takes four short steps."
      />
      <PublishForm />
    </Container>
  );
}
