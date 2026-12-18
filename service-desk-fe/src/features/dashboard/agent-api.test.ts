import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDashboardResponse, Page, TicketResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get },
}));

import { getAgentDashboard, getAssignedDashboardTickets } from "./api";

function ticket(id: number): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    createdById: 1,
    createdByName: "Employee",
    assignedToId: 11,
    assignedToName: "Agent",
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
  };
}

function page(
  content: TicketResponse[],
  totalPages: number,
): Page<TicketResponse> {
  return {
    content,
    totalElements: totalPages * 100 - (100 - content.length),
    totalPages,
    number: 0,
    size: 100,
    first: true,
    last: totalPages === 1,
    numberOfElements: content.length,
    empty: content.length === 0,
  };
}

describe("agent dashboard api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the agent summary from /dashboard/agent", async () => {
    const summary: AgentDashboardResponse = {
      assignedTickets: 5,
      inProgressTickets: 2,
      resolvedTickets: 9,
      overdueAssignedTickets: 1,
    };
    mocks.get.mockResolvedValueOnce({ data: summary });

    await expect(getAgentDashboard()).resolves.toEqual(summary);
    expect(mocks.get).toHaveBeenCalledWith("/dashboard/agent");
  });

  it("returns the first page of assigned tickets when there is only one page", async () => {
    mocks.get.mockResolvedValueOnce({ data: page([ticket(1)], 1) });

    await expect(getAssignedDashboardTickets()).resolves.toEqual([
      ticket(1),
    ]);
    expect(mocks.get).toHaveBeenCalledWith("/tickets/assigned-to-me", {
      params: { page: 0, size: 100, sortBy: "createdAt", direction: "DESC" },
    });
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("fetches every page and concatenates them in order", async () => {
    mocks.get
      .mockResolvedValueOnce({
        data: { ...page([ticket(1)], 2), number: 0, first: true, last: false },
      })
      .mockResolvedValueOnce({
        data: { ...page([ticket(2)], 2), number: 1, first: false, last: true },
      });

    await expect(getAssignedDashboardTickets()).resolves.toEqual([
      ticket(1),
      ticket(2),
    ]);
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets/assigned-to-me", {
      params: { page: 1, size: 100, sortBy: "createdAt", direction: "DESC" },
    });
  });
});
