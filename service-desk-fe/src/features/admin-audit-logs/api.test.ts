import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditLogResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: {
    get: mocks.get,
  },
}));

import { getAuditLogs } from "./api";

function log(id: number): AuditLogResponse {
  return {
    id,
    userId: 1,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: 1,
    oldValue: null,
    newValue: null,
    ipAddress: "127.0.0.1",
    createdAt: `2026-12-18T10:0${id}:00.000Z`,
  };
}

function page(content: AuditLogResponse[], number: number, totalPages: number) {
  return { content, totalElements: content.length, totalPages, number };
}

describe("admin audit logs api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches every page of audit logs with size 100 and dedupes ids", async () => {
    const controller = new AbortController();
    mocks.get
      .mockResolvedValueOnce({ data: page([log(3), log(2)], 0, 2) })
      .mockResolvedValueOnce({ data: page([log(2), log(1)], 1, 2) });

    const logs = await getAuditLogs({ signal: controller.signal });

    expect(logs.map((entry) => entry.id)).toEqual([3, 2, 1]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/admin/audit-logs", {
      params: { page: 0, size: 100 },
      signal: controller.signal,
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/admin/audit-logs", {
      params: { page: 1, size: 100 },
      signal: controller.signal,
    });
  });

  it("handles single page results", async () => {
    mocks.get.mockResolvedValueOnce({ data: page([log(1)], 0, 0) });

    await expect(getAuditLogs()).resolves.toEqual([log(1)]);
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("exposes only a read-only getter", async () => {
    const api = await import("./api");
    expect(Object.keys(api)).toEqual(["getAuditLogs"]);
  });
});
