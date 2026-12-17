import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "SLA Performance" };

export default function AdminSlaPerformancePage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/sla/performance"
      title="SLA Performance"
      description="Track SLA compliance trends and breached tickets."
    />
  );
}
