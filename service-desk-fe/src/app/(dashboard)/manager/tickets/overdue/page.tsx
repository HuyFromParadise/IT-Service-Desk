import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Overdue Tickets" };

export default function ManagerTicketsOverduePage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/tickets/overdue"
      title="Overdue Tickets"
      description="Tickets that have passed their SLA deadlines."
    />
  );
}
