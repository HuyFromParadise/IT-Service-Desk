import type { Metadata } from "next";
import { RolePlaceholder } from "@/features/dashboard/components/role-placeholder";

export const metadata: Metadata = { title: "Employee dashboard" };

export default function EmployeeDashboardPage() {
  return (
    <RolePlaceholder
      title="Employee dashboard"
      description="Your requests, recent activity and quick ticket actions will appear here."
    />
  );
}
