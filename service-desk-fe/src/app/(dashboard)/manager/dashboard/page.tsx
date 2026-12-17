import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Manager Dashboard" };

export default function ManagerDashboardPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/dashboard"
      title="Manager Dashboard"
      description="Department overview of ticket volume, workload and SLA performance."
    />
  );
}
