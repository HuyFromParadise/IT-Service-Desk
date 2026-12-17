import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Department Tickets" };

export default function ManagerTicketsPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/tickets"
      title="Department Tickets"
      description="Review and manage tickets raised for your department."
    />
  );
}
