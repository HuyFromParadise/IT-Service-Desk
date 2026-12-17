import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Create Support Ticket" };

export default function EmployeeCreateTicketPage() {
  return (
    <PlaceholderPage
      role="EMPLOYEE"
      path="/employee/create-ticket"
      title="Create Support Ticket"
      description="Report an IT issue and attach supporting details."
    />
  );
}
