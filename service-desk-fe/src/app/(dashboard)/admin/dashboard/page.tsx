import type { Metadata } from "next";
import { RolePlaceholder } from "@/features/dashboard/components/role-placeholder";

export const metadata: Metadata = { title: "Admin dashboard" };

export default function AdminDashboardPage() {
  return (
    <RolePlaceholder
      title="Admin dashboard"
      description="System-wide totals, user administration and audit activity will appear here."
    />
  );
}
