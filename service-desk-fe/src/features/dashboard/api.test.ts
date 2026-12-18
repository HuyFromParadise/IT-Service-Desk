import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  EmployeeDashboardResponse,
  Page,
  TicketResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get },
}));

import { getEmployeeDashboard, getMyDashboardTickets } from "./api";

function ticket(id: number): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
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

function page(
  content: TicketResponse[],
  pageNumber: number,
  totalPages: number,
): Page<TicketResponse> {
  return {
    content,
    totalElements: totalPages * 100 - (100 - content.length),
    totalPages,
    number: pageNumber,
    size: 100,
    first: pageNumber === 0,
    last: pageNumber === totalPages - 1,
    numberOfElements: content.length,
    empty: content.length === 0,
  };
}

describe("dashboard api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests the employee dashboard summary", async () => {
    const payload: EmployeeDashboardResponse = {
      myTotalTickets: 3,
      openTickets: 1,
      resolvedTickets: 2,
      recentActivity: [],
    };
    mocks.get.mockResolvedValueOnce({ data: payload });

    await expect(getEmployeeDashboard()).resolves.toEqual(payload);
    expect(mocks.get).toHaveBeenCalledWith("/dashboard/employee");
  });

  it("requests the first page of my tickets sorted by recent updates", async () => {
    const first = page([ticket(1)], 0, 1);
    mocks.get.mockResolvedValueOnce({ data: first });

    await expect(getMyDashboardTickets()).resolves.toEqual([ticket(1)]);
    expect(mocks.get).toHaveBeenCalledWith("/tickets/my", {
      params: {
        page: 0,
        size: 100,
        sortBy: "updatedAt",
        direction: "DESC",
      },
    });
  });

  it("fetches every page and concatenates tickets in order", async () => {
    const pages = [
      page([ticket(1), ticket(2)], 0, 3),
      page([ticket(3)], 1, 3),
      page([ticket(4), ticket(5)], 2, 3),
    ];
    mocks.get.mockImplementation(
      (_url: string, config: { params: { page: number } }) =>
        Promise.resolve({ data: pages[config.params.page] }),
    );

    await expect(getMyDashboardTickets()).resolves.toEqual([
      ticket(1),
      ticket(2),
      ticket(3),
      ticket(4),
      ticket(5),
    ]);
    expect(mocks.get).toHaveBeenCalledTimes(3);
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets/my", {
      params: {
        page: 1,
        size: 100,
        sortBy: "updatedAt",
        direction: "DESC",
      },
    });
  });
});
