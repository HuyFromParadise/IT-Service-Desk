import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Breached Tickets" };

export default function ManagerSlaBreachedPage() {
  return (
    <PlaceholderPage
      role="MANAGER"
      path="/manager/sla/breached"
      title="Breached Tickets"
      description="Tickets that have breached first response or resolution targets."
    />
  );
}
