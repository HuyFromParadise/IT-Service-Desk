import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Admin Dashboard" };

export default function AdminDashboardPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/dashboard"
      title="Admin Dashboard"
      description="System-wide overview of tickets, users and service desk health."
    />
  );
}
