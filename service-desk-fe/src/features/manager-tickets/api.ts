import { api } from "@/lib/axios";
import type {
  TicketHistoryResponse,
  TicketPriority,
  TicketResponse,
} from "@/types/api";
import { getDepartmentTickets } from "@/features/manager-dashboard/api";
import type { TicketHistoryBundle } from "./model";

export {
  assignDepartmentTicket,
  getDepartmentAgents,
  getDepartmentAgentRoster,
  getDepartmentTickets,
} from "@/features/manager-dashboard/api";

/** Change a department ticket's priority with an optional audit note. */
export async function changeDepartmentTicketPriority(
  ticketId: number,
  priority: TicketPriority,
  note?: string,
): Promise<TicketResponse> {
  const trimmedNote = note?.trim();
  const { data } = await api.patch<TicketResponse>(
    `/tickets/${ticketId}/priority`,
    trimmedNote ? { priority, note: trimmedNote } : { priority },
  );
  return data;
}

/**
 * MGR-08: the backend only exposes per-ticket history. Load every ticket in
 * the manager's department and then each ticket's history sequentially so the
 * assignment history view never fans out unbounded requests.
 */
export async function getDepartmentAssignmentHistory(options: {
  signal?: AbortSignal;
} = {}): Promise<TicketHistoryBundle[]> {
  const tickets = await getDepartmentTickets(options);
  const bundles: TicketHistoryBundle[] = [];

  for (const ticket of tickets) {
    const url = `/tickets/${ticket.id}/history`;
    const response = options.signal
      ? await api.get<TicketHistoryResponse[]>(url, { signal: options.signal })
      : await api.get<TicketHistoryResponse[]>(url);
    bundles.push({ ticket, history: response.data });
  }

  return bundles;
}
