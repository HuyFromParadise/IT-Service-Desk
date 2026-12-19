import type { Metadata } from "next";
import { ManagerSlaOverview } from "@/features/manager-sla/components/manager-sla-overview";

export const metadata: Metadata = { title: "Breached Tickets" };

export default function ManagerSlaBreachedPage() {
  return <ManagerSlaOverview mode="breached" />;
}
