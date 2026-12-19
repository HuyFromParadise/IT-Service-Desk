import type { Metadata } from "next";
import { ManagerAssignments } from "@/features/manager-tickets/components/manager-assignments";

export const metadata: Metadata = { title: "Assign Tickets" };

export default function ManagerAssignmentsPage() {
  return <ManagerAssignments />;
}
