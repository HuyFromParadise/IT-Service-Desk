import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "My Assigned Tickets" };

export default function AgentMyTicketsPage() {
  return (
    <PlaceholderPage
      role="AGENT"
      path="/agent/my-tickets"
      title="My Assigned Tickets"
      description="All tickets currently assigned to you."
    />
  );
}
