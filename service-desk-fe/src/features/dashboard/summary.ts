import type { TicketResponse } from "@/types/api";

export type DashboardStatusCounts = Record<
  | "NEW"
  | "IN_PROGRESS"
  | "WAITING_FOR_EMPLOYEE"
  | "RESOLVED"
  | "CLOSED",
  number
>;

export const EMPTY_TICKET_COUNTS: DashboardStatusCounts = {
  NEW: 0,
  IN_PROGRESS: 0,
  WAITING_FOR_EMPLOYEE: 0,
  RESOLVED: 0,
  CLOSED: 0,
};

/**
 * Derive the employee dashboard card counts from the employee's tickets.
 * Other statuses (OPEN, REOPENED, CANCELLED) are intentionally not cards.
 */
export function countTicketsByDashboardStatus(
  tickets: readonly TicketResponse[],
): DashboardStatusCounts {
  const counts: DashboardStatusCounts = { ...EMPTY_TICKET_COUNTS };

  for (const ticket of tickets) {
    if (ticket.status in counts) {
      counts[ticket.status as keyof DashboardStatusCounts] += 1;
    }
  }

  return counts;
}
