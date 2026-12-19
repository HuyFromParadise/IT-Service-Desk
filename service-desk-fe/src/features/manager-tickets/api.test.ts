import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  Page,
  TicketHistoryResponse,
  TicketResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, patch: mocks.patch },
}));

import {
  changeDepartmentTicketPriority,
  getDepartmentAssignmentHistory,
  getDepartmentTickets,
} from "./api";

function ticket(id: number): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "OPEN",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 2,
    departmentName: "Network",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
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

describe("manager tickets api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches department tickets through paginated, sorted endpoint calls", async () => {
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

  it("changes priority with an audit note", async () => {
    const updated = ticket(1);
    updated.priority = "CRITICAL";
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(
      changeDepartmentTicketPriority(1, "CRITICAL", "  Customer impact  "),
    ).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/tickets/1/priority", {
      priority: "CRITICAL",
      note: "Customer impact",
    });
  });

  it("omits a blank audit note", async () => {
    const updated = ticket(1);
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await changeDepartmentTicketPriority(1, "HIGH", "   ");
    expect(mocks.patch).toHaveBeenCalledWith("/tickets/1/priority", {
      priority: "HIGH",
    });
  });

  it("fetches every department ticket's history sequentially", async () => {
    const tickets = [ticket(1), ticket(2)];
    const histories: TicketHistoryResponse[][] = [
      [
        {
          id: 1,
          ticketId: 1,
          changedById: 9,
          changedByName: "Morgan Manager",
          actionType: "ASSIGNED",
          fieldName: "assignedTo",
          oldValue: "Unassigned",
          newValue: "Grace Hopper",
          note: "Assigned",
          createdAt: "2026-12-18T10:00:00.000Z",
        },
      ],
      [],
    ];

    mocks.get.mockImplementation((url: string) => {
      if (url === "/tickets/department") {
        return Promise.resolve({ data: page(tickets, 0, 1) });
      }
      if (url === "/tickets/1/history") {
        return Promise.resolve({ data: histories[0] });
      }
      if (url === "/tickets/2/history") {
        return Promise.resolve({ data: histories[1] });
      }
      return Promise.reject(new Error(`Unexpected url ${url}`));
    });

    await expect(getDepartmentAssignmentHistory()).resolves.toEqual([
      { ticket: tickets[0], history: histories[0] },
      { ticket: tickets[1], history: histories[1] },
    ]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/tickets/department", {
      params: {
        page: 0,
        size: 100,
        sortBy: "createdAt",
        direction: "DESC",
      },
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets/1/history");
    expect(mocks.get).toHaveBeenNthCalledWith(3, "/tickets/2/history");
  });

  it("forwards the abort signal to each history request", async () => {
    const controller = new AbortController();
    mocks.get.mockImplementation((url: string) => {
      if (url === "/tickets/department") {
        return Promise.resolve({ data: page([ticket(1)], 0, 1) });
      }
      return Promise.resolve({ data: [] });
    });

    await getDepartmentAssignmentHistory({ signal: controller.signal });
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/tickets/department", {
      params: {
        page: 0,
        size: 100,
        sortBy: "createdAt",
        direction: "DESC",
      },
      signal: controller.signal,
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets/1/history", {
      signal: controller.signal,
    });
  });

  it("rejects when any ticket history request fails", async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === "/tickets/department") {
        return Promise.resolve({ data: page([ticket(1), ticket(2)], 0, 1) });
      }
      if (url === "/tickets/1/history") {
        return Promise.resolve({ data: [] });
      }
      return Promise.reject(new Error("History unavailable"));
    });

    await expect(getDepartmentAssignmentHistory()).rejects.toThrow(
      "History unavailable",
    );
  });
});
