import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ManagerDashboardResponse,
  Page,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, patch: mocks.patch },
}));

import {
  assignDepartmentTicket,
  getDepartmentAgents,
  getDepartmentAgentRoster,
  getDepartmentTickets,
  getManagerDashboard,
} from "./api";

function ticket(id: number): TicketResponse {
  return {
    id,
    ticketNumber: `TKT-${id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 7,
    departmentName: "IT Operations",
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

describe("manager dashboard api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests the manager dashboard summary", async () => {
    const payload: ManagerDashboardResponse = {
      departmentId: 7,
      departmentName: "IT Operations",
      departmentTickets: 5,
      openTickets: 3,
      unassignedTickets: 1,
      overdueTickets: 1,
      agentWorkload: [],
    };
    mocks.get.mockResolvedValueOnce({ data: payload });

    await expect(getManagerDashboard()).resolves.toEqual(payload);
    expect(mocks.get).toHaveBeenCalledWith("/dashboard/manager");
  });

  it("fetches every page of the manager's department tickets", async () => {
    const pages = [
      page([ticket(1), ticket(2)], 0, 2),
      page([ticket(3)], 1, 2),
    ];
    mocks.get.mockImplementation(
      (_url: string, config: { params: { page: number } }) =>
        Promise.resolve({ data: pages[config.params.page] }),
    );

    await expect(getDepartmentTickets()).resolves.toEqual([
      ticket(1),
      ticket(2),
      ticket(3),
    ]);
    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/tickets/department", {
      params: {
        page: 0,
        size: 100,
        sortBy: "createdAt",
        direction: "DESC",
      },
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets/department", {
      params: {
        page: 1,
        size: 100,
        sortBy: "createdAt",
        direction: "DESC",
      },
    });
  });

  it("requests remaining pages sequentially to avoid request fan-out", async () => {
    const pages = [
      page([ticket(1)], 0, 3),
      page([ticket(2)], 1, 3),
      page([ticket(3)], 2, 3),
    ];
    let active = 0;
    let maxActive = 0;
    mocks.get.mockImplementation(
      async (_url: string, config: { params: { page: number } }) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await Promise.resolve();
        active -= 1;
        return { data: pages[config.params.page] };
      },
    );

    await expect(getDepartmentTickets()).resolves.toEqual([
      ticket(1),
      ticket(2),
      ticket(3),
    ]);
    expect(maxActive).toBe(1);
  });

  it("requests active agents for the manager's department", async () => {
    const agents: UserDetailResponse[] = [
      {
        id: 11,
        fullName: "Grace Hopper",
        email: "grace@company.com",
        status: "ACTIVE",
        departmentId: 7,
        departmentName: "IT Operations",
        roles: ["ROLE_AGENT"],
      },
    ];
    mocks.get.mockResolvedValueOnce({ data: agents });

    await expect(getDepartmentAgents(7)).resolves.toEqual(agents);
    expect(mocks.get).toHaveBeenCalledWith("/users/department/7/agents", {
      params: { activeOnly: true },
    });
  });

  it("assigns a ticket to the selected agent", async () => {
    const updated = ticket(1);
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(assignDepartmentTicket(1, 11)).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/tickets/1/assign", {
      agentId: 11,
    });
  });

  it("includes the trimmed assignment note when provided", async () => {
    const updated = ticket(1);
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(
      assignDepartmentTicket(1, 11, "  Network specialist  "),
    ).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/tickets/1/assign", {
      agentId: 11,
      note: "Network specialist",
    });
  });

  it("omits a blank assignment note", async () => {
    const updated = ticket(1);
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await assignDepartmentTicket(1, 11, "   ");
    expect(mocks.patch).toHaveBeenCalledWith("/tickets/1/assign", {
      agentId: 11,
    });
  });

  it("requests the full agent roster including inactive agents", async () => {
    const agents: UserDetailResponse[] = [
      {
        id: 13,
        fullName: "Rita Inactive",
        email: "rita@company.com",
        status: "INACTIVE",
        departmentId: 7,
        departmentName: "IT Operations",
        roles: ["ROLE_AGENT"],
      },
    ];
    mocks.get.mockResolvedValueOnce({ data: agents });

    await expect(getDepartmentAgentRoster(7)).resolves.toEqual(agents);
    expect(mocks.get).toHaveBeenCalledWith("/users/department/7/agents", {
      params: { activeOnly: false },
    });
  });
});
