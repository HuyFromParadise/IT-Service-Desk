import type { Metadata } from "next";
import { CreateTicketFlow } from "@/features/tickets/components/create-ticket-flow";

export const metadata: Metadata = { title: "Create Support Ticket" };

export default function EmployeeCreateTicketPage() {
  return <CreateTicketFlow />;
}
