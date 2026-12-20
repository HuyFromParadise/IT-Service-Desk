"use client";

import { useSearchParams } from "next/navigation";
import { parseTicketId } from "@/features/ticket-detail/model";
import { AdminTicketDetail } from "./admin-ticket-detail";
import { AdminTicketsList } from "./admin-tickets-list";

/**
 * `/admin/tickets` hosts the ADM-05 monitoring table and the read-only
 * detail/history view, switched by the `ticket` query param. Other query
 * params (`departmentId`, `categoryId`, filters) remain URL-backed filters
 * for the table, so links from departments and categories land pre-filtered.
 */
export function AdminTicketsWorkspace() {
  const searchParams = useSearchParams();
  const ticketId = parseTicketId(searchParams.toString());

  if (ticketId !== null) {
    const backParams = new URLSearchParams(searchParams.toString());
    backParams.delete("ticket");
    backParams.delete("section");
    const query = backParams.toString();
    return (
      <AdminTicketDetail
        ticketId={ticketId}
        focusHistory={searchParams.get("section") === "history"}
        backHref={query ? `/admin/tickets?${query}` : "/admin/tickets"}
      />
    );
  }

  return <AdminTicketsList />;
}
