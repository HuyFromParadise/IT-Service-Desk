import type { Metadata } from "next";
import { ManagerAssignmentHistory } from "@/features/manager-tickets/components/manager-assignment-history";

export const metadata: Metadata = { title: "Assignment History" };

export default function ManagerAssignmentsHistoryPage() {
  return <ManagerAssignmentHistory />;
}
