import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Agent Workload" };

export default function ManagerWorkloadPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/workload"
      title="Agent Workload"
      description="Compare active tickets, priorities and SLA pressure per agent."
    />
  );
}
