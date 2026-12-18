import type { Metadata } from "next";
import { ManagerDashboard } from "@/features/manager-dashboard/components/manager-dashboard";

export const metadata: Metadata = { title: "Manager Dashboard" };

export default function ManagerDashboardPage() {
  return <ManagerDashboard />;
}
