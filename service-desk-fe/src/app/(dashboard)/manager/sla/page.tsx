import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "SLA Overview" };

export default function ManagerSlaPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/sla"
      title="SLA Overview"
      description="Monitor SLA status for your department's tickets."
    />
  );
}
