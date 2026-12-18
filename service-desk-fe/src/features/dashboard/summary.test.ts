import { describe, expect, it } from "vitest";
import type { TicketResponse } from "@/types/api";
import {
  countTicketsByDashboardStatus,
  EMPTY_TICKET_COUNTS,
} from "./summary";

function ticket(
  status: TicketResponse["status"],
  id: number,
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: "Issue",
    description: "Details",
    categoryId: null,
    categoryName: null,
    priority: "MEDIUM",
    status,
    createdById: 1,
    createdByName: "Employee",
    assignedToId: null,
    assignedToName: null,
    departmentId: null,
    departmentName: null,
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
  };
}

describe("countTicketsByDashboardStatus", () => {
  it("returns zero counts for no tickets", () => {
    expect(countTicketsByDashboardStatus([])).toEqual(EMPTY_TICKET_COUNTS);
    expect(EMPTY_TICKET_COUNTS).toEqual({
      NEW: 0,
      IN_PROGRESS: 0,
      WAITING_FOR_EMPLOYEE: 0,
      RESOLVED: 0,
      CLOSED: 0,
    });
  });

  it("counts the six dashboard statuses independently", () => {
    const tickets = [
      ticket("NEW", 1),
      ticket("NEW", 2),
      ticket("IN_PROGRESS", 3),
      ticket("WAITING_FOR_EMPLOYEE", 4),
      ticket("RESOLVED", 5),
      ticket("CLOSED", 6),
      // Not shown as its own dashboard card.
      ticket("OPEN", 7),
      ticket("REOPENED", 8),
      ticket("CANCELLED", 9),
    ];

    expect(countTicketsByDashboardStatus(tickets)).toEqual({
      NEW: 2,
      IN_PROGRESS: 1,
      WAITING_FOR_EMPLOYEE: 1,
      RESOLVED: 1,
      CLOSED: 1,
    });
  });
});
