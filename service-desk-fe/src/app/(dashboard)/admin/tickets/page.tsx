import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "All Tickets" };

export default function AdminTicketsPage() {
  return (
    <PlaceholderPage
      role="ADMIN"
      path="/admin/tickets"
      title="All Tickets"
      description="Monitor every support ticket across the organization."
    />
  );
}
