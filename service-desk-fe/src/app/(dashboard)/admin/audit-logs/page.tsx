import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Activity Logs" };

export default function AdminAuditLogsPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/audit-logs"
      title="Activity Logs"
      description="Read-only audit trail of sensitive system actions."
    />
  );
}
