import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "SLA Policies" };

export default function AdminSlaPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/sla"
      title="SLA Policies"
      description="Configure response and resolution targets by priority."
    />
  );
}
