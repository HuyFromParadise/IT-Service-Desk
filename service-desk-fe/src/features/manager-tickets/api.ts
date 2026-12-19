import { api } from "@/lib/axios";
import type { TicketPriority, TicketResponse } from "@/types/api";

export {
  assignDepartmentTicket,
  getDepartmentAgents,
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
