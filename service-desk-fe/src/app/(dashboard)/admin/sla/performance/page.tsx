import type { Metadata } from "next";
import { SlaPerformance } from "@/features/admin-sla/components/sla-performance";

export const metadata: Metadata = { title: "SLA Performance" };

export default function AdminSlaPerformancePage() {
  return <SlaPerformance />;
}
