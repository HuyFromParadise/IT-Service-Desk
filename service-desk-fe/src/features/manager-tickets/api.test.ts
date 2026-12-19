import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Page, TicketResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, patch: mocks.patch },
}));

import {
  changeDepartmentTicketPriority,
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
});
