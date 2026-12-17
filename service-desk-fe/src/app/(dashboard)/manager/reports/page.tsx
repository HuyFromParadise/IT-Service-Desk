import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Department Reports" };

export default function ManagerReportsPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/reports"
      title="Department Reports"
      description="View and export department performance reports."
    />
  );
}
