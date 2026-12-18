"use client";

import { useSearchParams } from "next/navigation";
import { EmployeeTicketDetail } from "@/features/ticket-detail/components/employee-ticket-detail";
import { parseTicketId } from "@/features/ticket-detail/model";
import { MyRequestsView } from "./my-requests-view";

export function MyRequestsPage() {
  const searchParams = useSearchParams();
  const ticketId = parseTicketId(searchParams.toString());

  if (ticketId !== null) {
    return <EmployeeTicketDetail ticketId={ticketId} />;
  }

  return <MyRequestsView />;
}
