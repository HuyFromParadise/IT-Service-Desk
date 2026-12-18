import type { Metadata } from "next";
import { AgentQueueView } from "@/features/agent-tickets/components/agent-queue-view";

export const metadata: Metadata = { title: "Ticket Queue" };

export default function AgentQueuePage() {
  return <AgentQueueView />;
}
