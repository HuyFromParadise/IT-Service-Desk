import type { Metadata } from "next";
import { ManagerAgentsWorkspace } from "@/features/manager-agents/components/manager-agents-workspace";

export const metadata: Metadata = { title: "Agent List" };

export default function ManagerAgentsPage() {
  return <ManagerAgentsWorkspace />;
}
