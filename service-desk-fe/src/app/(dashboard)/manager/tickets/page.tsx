import type { Metadata } from "next";
import { ManagerTicketsWorkspace } from "@/features/manager-tickets/components/manager-tickets-workspace";

export const metadata: Metadata = { title: "Department Tickets" };

export default function ManagerTicketsPage() {
  return <ManagerTicketsWorkspace />;
}
