import type { Metadata } from "next";
import { ManagerWorkload } from "@/features/manager-agents/components/manager-workload";

export const metadata: Metadata = { title: "Agent Workload" };

export default function ManagerWorkloadPage() {
  return <ManagerWorkload />;
}
