import type { Metadata } from "next";
import { AgentTicketsWorkspace } from "@/features/agent-tickets/components/agent-tickets-workspace";

export const metadata: Metadata = { title: "My Assigned Tickets" };

export default function AgentMyTicketsPage() {
  return <AgentTicketsWorkspace />;
}
