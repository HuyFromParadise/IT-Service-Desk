import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AttachmentResponse,
  CategoryResponse,
  TicketResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, post: mocks.post },
}));

import {
  createTicket,
  getCategories,
  uploadTicketAttachment,
} from "./api";

const CATEGORY: CategoryResponse = {
  id: 3,
  name: "Network",
  description: "Connectivity issues",
  defaultDepartmentId: 1,
  defaultDepartmentName: "IT",
  active: true,
  createdAt: "2026-12-01T08:00:00.000Z",
};

const TICKET: TicketResponse = {
  id: 42,
  ticketNumber: "SD-1042",
  title: "VPN disconnects",
  description: "Details",
  categoryId: 3,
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
  createdAt: "2026-12-18T10:00:00.000Z",
  updatedAt: "2026-12-18T10:00:00.000Z",
  resolvedAt: null,
  closedAt: null,
};

describe("tickets api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads active categories", async () => {
    mocks.get.mockResolvedValueOnce({ data: [CATEGORY] });

    await expect(getCategories()).resolves.toEqual([CATEGORY]);
    expect(mocks.get).toHaveBeenCalledWith("/categories");
  });

  it("creates a ticket with the backend payload", async () => {
    const payload = {
      title: "VPN disconnects",
      description: "Details",
      categoryId: 3,
      priority: "HIGH" as const,
    };
    mocks.post.mockResolvedValueOnce({ data: TICKET });

    await expect(createTicket(payload)).resolves.toEqual(TICKET);
    expect(mocks.post).toHaveBeenCalledWith("/tickets", payload);
  });

  it("uploads an attachment as multipart form data and reports progress", async () => {
    const attachment: AttachmentResponse = {
      id: 9,
      ticketId: 42,
      uploadedById: 7,
      uploadedByName: "Ada Lovelace",
      fileName: "error.png",
      fileType: "image/png",
      fileSize: 2048,
      createdAt: "2026-12-18T10:01:00.000Z",
    };
    mocks.post.mockImplementationOnce(
      (_url: string, _body: FormData, config: { onUploadProgress?: (event: { loaded: number; total?: number }) => void }) => {
        config.onUploadProgress?.({ loaded: 512, total: 2048 });
        config.onUploadProgress?.({ loaded: 2048, total: 2048 });
        return Promise.resolve({ data: attachment });
      },
    );
    const file = new File(["png-bytes"], "error.png", { type: "image/png" });
    const onProgress = vi.fn();

    await expect(
      uploadTicketAttachment(42, file, onProgress),
    ).resolves.toEqual(attachment);

    expect(mocks.post).toHaveBeenCalledTimes(1);
    const [url, body] = mocks.post.mock.calls[0];
    expect(url).toBe("/tickets/42/attachments");
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("file")).toBe(file);
    expect(onProgress).toHaveBeenNthCalledWith(1, 25);
    expect(onProgress).toHaveBeenNthCalledWith(2, 100);
  });

  it("falls back to the file size when total progress is unknown", async () => {
    mocks.post.mockImplementationOnce(
      (_url: string, _body: FormData, config: { onUploadProgress?: (event: { loaded: number; total?: number }) => void }) => {
        config.onUploadProgress?.({ loaded: 512 });
        return Promise.resolve({
          data: { ...TICKET, id: 9 } satisfies Partial<AttachmentResponse>,
        });
      },
    );
    const file = new File(["x".repeat(2048)], "log.txt", { type: "text/plain" });
    const onProgress = vi.fn();

    await uploadTicketAttachment(42, file, onProgress);

    expect(onProgress).toHaveBeenCalledWith(25);
  });
});
