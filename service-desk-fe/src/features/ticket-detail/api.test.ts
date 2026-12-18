import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketHistoryResponse,
  TicketResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: {
    get: mocks.get,
    post: mocks.post,
    patch: mocks.patch,
    delete: mocks.delete,
  },
}));

import {
  addTicketComment,
  changeTicketStatus,
  closeTicket,
  deleteTicketAttachment,
  downloadTicketAttachment,
  getTicket,
  getTicketAttachments,
  getTicketComments,
  getTicketHistory,
  reopenTicket,
} from "./api";

function ticket(): TicketResponse {
  return {
    id: 11,
    ticketNumber: "TKT-20261218-9E460",
    title: "Day 7 real backend VPN smoke test",
    description: "VPN drops every 10 minutes",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "IN_PROGRESS",
    createdById: 50,
    createdByName: "Day 7 Smoke",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: "2026-12-19T10:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-18T10:00:00.000Z",
    updatedAt: "2026-12-18T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
  };
}

function history(): TicketHistoryResponse[] {
  return [
    {
      id: 1,
      ticketId: 11,
      changedById: 50,
      changedByName: "Day 7 Smoke",
      actionType: "CREATED",
      fieldName: "status",
      oldValue: null,
      newValue: "NEW",
      note: "Ticket created",
      createdAt: "2026-12-18T10:00:00.000Z",
    },
  ];
}

function comment(): CommentResponse {
  return {
    id: 3,
    ticketId: 11,
    userId: 11,
    authorName: "Grace Hopper",
    content: "Can you share a screenshot?",
    internal: false,
    deleted: false,
    createdAt: "2026-12-18T11:00:00.000Z",
    updatedAt: "2026-12-18T11:00:00.000Z",
  };
}

function attachment(): AttachmentResponse {
  return {
    id: 8,
    ticketId: 11,
    uploadedById: 50,
    uploadedByName: "Day 7 Smoke",
    fileName: "vpn-logs.txt",
    fileType: "text/plain",
    fileSize: 2048,
    createdAt: "2026-12-18T10:05:00.000Z",
  };
}

describe("ticket detail api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the ticket, history, comments and attachments for the authorized ticket", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: ticket() })
      .mockResolvedValueOnce({ data: history() })
      .mockResolvedValueOnce({ data: [comment()] })
      .mockResolvedValueOnce({ data: [attachment()] });

    await expect(getTicket(11)).resolves.toEqual(ticket());
    await expect(getTicketHistory(11)).resolves.toEqual(history());
    await expect(getTicketComments(11)).resolves.toEqual([comment()]);
    await expect(getTicketAttachments(11)).resolves.toEqual([attachment()]);

    expect(mocks.get).toHaveBeenNthCalledWith(1, "/tickets/11");
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets/11/history");
    expect(mocks.get).toHaveBeenNthCalledWith(3, "/tickets/11/comments");
    expect(mocks.get).toHaveBeenNthCalledWith(4, "/tickets/11/attachments");
  });

  it("posts public employee comments with trimmed content", async () => {
    mocks.post.mockResolvedValueOnce({ data: comment() });

    await expect(addTicketComment(11, "  Here is the screenshot  ")).resolves.toEqual(
      comment(),
    );
    expect(mocks.post).toHaveBeenCalledWith("/tickets/11/comments", {
      content: "Here is the screenshot",
      internal: false,
    });
  });

  it("downloads attachments as authorized blobs instead of direct URLs", async () => {
    const blob = new Blob(["log line"], { type: "text/plain" });
    mocks.get.mockResolvedValueOnce({ data: blob });

    await expect(downloadTicketAttachment(8)).resolves.toBe(blob);
    expect(mocks.get).toHaveBeenCalledWith("/attachments/8/download", {
      responseType: "blob",
    });
  });

  it("closes a ticket through POST /tickets/{id}/close", async () => {
    const closed = { ...ticket(), status: "CLOSED" as const };
    mocks.post.mockResolvedValueOnce({ data: closed });

    await expect(closeTicket(11)).resolves.toEqual(closed);
    expect(mocks.post).toHaveBeenCalledWith("/tickets/11/close", {});
    mocks.post.mockClear();
    mocks.post.mockResolvedValueOnce({ data: closed });

    await closeTicket(11, "Confirmed fixed");
    expect(mocks.post).toHaveBeenCalledWith("/tickets/11/close", {
      note: "Confirmed fixed",
    });
  });

  it("reopens a ticket with a required trimmed reason", async () => {
    const reopened = { ...ticket(), status: "REOPENED" as const };
    mocks.post.mockResolvedValueOnce({ data: reopened });

    await expect(reopenTicket(11, "  Still disconnecting  ")).resolves.toEqual(
      reopened,
    );
    expect(mocks.post).toHaveBeenCalledWith("/tickets/11/reopen", {
      reason: "Still disconnecting",
    });
  });

  it("deletes an attachment through DELETE /attachments/{id}", async () => {
    mocks.delete.mockResolvedValueOnce({});

    await expect(deleteTicketAttachment(8)).resolves.toBeUndefined();
    expect(mocks.delete).toHaveBeenCalledWith("/attachments/8");
  });

  it("changes status through PATCH /tickets/{id}/status", async () => {
    const updated = { ...ticket(), status: "IN_PROGRESS" as const };
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(changeTicketStatus(11, "IN_PROGRESS")).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/tickets/11/status", {
      status: "IN_PROGRESS",
    });

    mocks.patch.mockResolvedValueOnce({ data: updated });
    await changeTicketStatus(11, "IN_PROGRESS", "Back to work");
    expect(mocks.patch).toHaveBeenLastCalledWith("/tickets/11/status", {
      status: "IN_PROGRESS",
      note: "Back to work",
    });
  });
});
