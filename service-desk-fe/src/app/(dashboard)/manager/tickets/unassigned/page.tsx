import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Unassigned Tickets" };

export default function ManagerTicketsUnassignedPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/tickets/unassigned"
      title="Unassigned Tickets"
      description="Tickets still waiting for an agent assignment."
    />
  );
}
