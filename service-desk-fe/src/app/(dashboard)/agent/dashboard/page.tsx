import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Agent Dashboard" };

export default function AgentDashboardPage() {
  return (
    <PlaceholderPage
      role="AGENT"
      path="/agent/dashboard"
      title="Agent Dashboard"
      description="Your assigned tickets, pending tasks and SLA alerts."
    />
  );
}
