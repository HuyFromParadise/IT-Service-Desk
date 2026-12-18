import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Page, TicketResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get },
}));

import { getMyTickets } from "./api";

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
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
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

describe("my requests api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests the first page of own tickets from the scoped tickets endpoint", async () => {
    const first = page([ticket(1)], 0, 1);
    mocks.get.mockResolvedValueOnce({ data: first });

    await expect(getMyTickets()).resolves.toEqual([ticket(1)]);
    expect(mocks.get).toHaveBeenCalledWith("/tickets", {
      params: {
        page: 0,
        size: 100,
        sortBy: "updatedAt",
        direction: "DESC",
      },
    });
  });

  it("fetches every page when there are more than 100 own tickets", async () => {
    const pages = [
      page([ticket(1), ticket(2)], 0, 3),
      page([ticket(3)], 1, 3),
      page([ticket(4), ticket(5)], 2, 3),
    ];
    mocks.get.mockImplementation(
      (_url: string, config: { params: { page: number } }) =>
        Promise.resolve({ data: pages[config.params.page] }),
    );

    await expect(getMyTickets()).resolves.toEqual([
      ticket(1),
      ticket(2),
      ticket(3),
      ticket(4),
      ticket(5),
    ]);
    expect(mocks.get).toHaveBeenCalledTimes(3);
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets", {
      params: {
        page: 1,
        size: 100,
        sortBy: "updatedAt",
        direction: "DESC",
      },
    });
    expect(mocks.get).toHaveBeenNthCalledWith(3, "/tickets", {
      params: {
        page: 2,
        size: 100,
        sortBy: "updatedAt",
        direction: "DESC",
      },
    });
  });
});
