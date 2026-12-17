import type { Metadata } from "next";
import { RolePlaceholder } from "@/features/dashboard/components/role-placeholder";

export const metadata: Metadata = { title: "Agent dashboard" };

export default function AgentDashboardPage() {
  return (
    <RolePlaceholder
      title="Agent dashboard"
      description="Your assigned queue and ticket workload will appear here."
    />
  );
}
