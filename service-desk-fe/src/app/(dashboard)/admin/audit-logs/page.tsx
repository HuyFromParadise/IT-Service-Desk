import type { Metadata } from "next";
import { AdminAuditLogs } from "@/features/admin-audit-logs/components/admin-audit-logs";

export const metadata: Metadata = { title: "Activity Logs" };

export default function AdminAuditLogsPage() {
  return <AdminAuditLogs />;
}
