import type { Metadata } from "next";
import { RolePlaceholder } from "@/features/dashboard/components/role-placeholder";

export const metadata: Metadata = { title: "Manager dashboard" };

export default function ManagerDashboardPage() {
  return (
    <RolePlaceholder
      title="Manager dashboard"
      description="Team performance, SLA compliance and workload overview will appear here."
    />
  );
}
