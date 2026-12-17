import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Ticket Queue" };

export default function AgentQueuePage() {
  return (
    <PlaceholderPage
      role="AGENT"
      path="/agent/queue"
      title="Ticket Queue"
      description="Tickets waiting for employee input or reopened for follow-up."
    />
  );
}
