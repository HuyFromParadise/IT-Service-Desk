import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Assignment History" };

export default function ManagerAssignmentsHistoryPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/assignments/history"
      title="Assignment History"
      description="Audit trail of ticket assignments and reassignments."
    />
  );
}
