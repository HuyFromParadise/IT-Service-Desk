import type { Metadata } from "next";
import { AgentMyTicketsView } from "@/features/agent-tickets/components/agent-my-tickets-view";

export const metadata: Metadata = { title: "My Assigned Tickets" };

export default function AgentMyTicketsPage() {
  return <AgentMyTicketsView />;
}
