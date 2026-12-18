import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Page, TicketResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, post: mocks.post },
}));

import { getMyAssignedTickets, uploadTicketAttachment } from "./api";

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
  number: number,
): Page<TicketResponse> {
  return {
    content,
    totalElements: totalPages * 100 - (100 - content.length),
    totalPages,
    number,
    size: 100,
    first: number === 0,
    last: number === totalPages - 1,
    numberOfElements: content.length,
    empty: content.length === 0,
  };
}

describe("tickets api assigned list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the only page when tickets fit in one request", async () => {
    mocks.get.mockResolvedValueOnce({ data: page([ticket(1)], 1, 0) });

    await expect(getMyAssignedTickets()).resolves.toEqual([ticket(1)]);
    expect(mocks.get).toHaveBeenCalledWith("/tickets/assigned-to-me", {
      params: { page: 0, size: 100, sortBy: "createdAt", direction: "DESC" },
    });
  });

  it("concatenates every page in order", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: page([ticket(1)], 2, 0) })
      .mockResolvedValueOnce({ data: page([ticket(2)], 2, 1) });

    await expect(getMyAssignedTickets()).resolves.toEqual([
      ticket(1),
      ticket(2),
    ]);
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });

  it("keeps uploading attachments as multipart form data", async () => {
    const file = new File(["png"], "shot.png", { type: "image/png" });
    mocks.post.mockResolvedValueOnce({ data: { id: 9 } });

    await uploadTicketAttachment(3, file);
    expect(mocks.post).toHaveBeenCalledWith(
      "/tickets/3/attachments",
      expect.any(FormData),
      expect.objectContaining({ onUploadProgress: expect.any(Function) }),
    );
  });
});
