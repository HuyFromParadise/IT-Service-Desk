import type { Metadata } from "next";
import { AdminDashboard } from "@/features/admin-dashboard/components/admin-dashboard";

export const metadata: Metadata = { title: "Admin Dashboard" };

export default function AdminDashboardPage() {
  return <AdminDashboard />;
}
