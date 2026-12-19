import type { Metadata } from "next";
import { ManagerSlaOverview } from "@/features/manager-sla/components/manager-sla-overview";

export const metadata: Metadata = { title: "SLA Overview" };

export default function ManagerSlaPage() {
  return <ManagerSlaOverview />;
}
