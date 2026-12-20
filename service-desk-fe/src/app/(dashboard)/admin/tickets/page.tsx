import type { Metadata } from "next";
import { AdminTicketsWorkspace } from "@/features/admin-tickets/components/admin-tickets-workspace";

export const metadata: Metadata = { title: "All Tickets" };

export default function AdminTicketsPage() {
  return <AdminTicketsWorkspace />;
}
