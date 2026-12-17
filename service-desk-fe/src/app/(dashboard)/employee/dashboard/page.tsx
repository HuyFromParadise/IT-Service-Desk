import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Employee Dashboard" };

export default function EmployeeDashboardPage() {
  return (
    <PlaceholderPage
      role="EMPLOYEE"
      path="/employee/dashboard"
      title="Employee Dashboard"
      description="Your requests, recent activity and quick ticket actions."
    />
  );
}
