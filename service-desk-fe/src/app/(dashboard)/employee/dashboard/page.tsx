import type { Metadata } from "next";
import { EmployeeDashboard } from "@/features/dashboard/components/employee-dashboard";

export const metadata: Metadata = { title: "Employee Dashboard" };

export default function EmployeeDashboardPage() {
  return <EmployeeDashboard />;
}
