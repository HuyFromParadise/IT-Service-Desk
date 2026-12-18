"use client";

import { useSearchParams } from "next/navigation";
import { parseTicketId } from "@/features/ticket-detail/model";
import { AgentMyTicketsView } from "./agent-my-tickets-view";
import { AgentTicketDetail } from "./agent-ticket-detail";

/**
 * `/agent/my-tickets` hosts both the assigned list and the AGT-03 detail
 * workspace, switched by the `ticket` query param (same pattern as
 * EMP-03/EMP-04).
 */
export function AgentTicketsWorkspace() {
  const searchParams = useSearchParams();
  const ticketId = parseTicketId(searchParams.toString());

  if (ticketId !== null) {
    return <AgentTicketDetail ticketId={ticketId} />;
  }

  return <AgentMyTicketsView />;
}
