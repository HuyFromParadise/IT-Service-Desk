import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Assign Tickets" };

export default function ManagerAssignmentsPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/assignments"
      title="Assign Tickets"
      description="Assign unassigned tickets to available agents."
    />
  );
}
