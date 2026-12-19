"use client";

import { useSearchParams } from "next/navigation";
import { parseTicketId } from "@/features/ticket-detail/model";
import { ManagerDepartmentTickets } from "./manager-department-tickets";
import { ManagerTicketDetail } from "./manager-ticket-detail";

/**
 * `/manager/tickets` hosts both the MGR-02 department table and the
 * read-only detail/history view, switched by the `ticket` query param.
 */
export function ManagerTicketsWorkspace() {
  const searchParams = useSearchParams();
  const ticketId = parseTicketId(searchParams.toString());

  if (ticketId !== null) {
    return <ManagerTicketDetail ticketId={ticketId} />;
  }

  return <ManagerDepartmentTickets />;
}
