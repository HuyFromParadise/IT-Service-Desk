import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Agent List" };

export default function ManagerAgentsPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/agents"
      title="Agent List"
      description="View agents in your department and their current workload."
    />
  );
}
