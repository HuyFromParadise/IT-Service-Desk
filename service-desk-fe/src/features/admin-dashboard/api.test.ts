import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AdminDashboardResponse,
  AuditLogResponse,
  Page,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get },
}));

import {
  getAdminDashboard,
  getAdminTickets,
  getAdminUsers,
  getRecentAdminActivities,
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

function user(id: number): UserDetailResponse {
  return {
    id,
    fullName: `User ${id}`,
    email: `user${id}@company.com`,
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_EMPLOYEE"],
  };
}

function page<T>(
  content: T[],
  pageNumber: number,
  totalPages: number,
): Page<T> {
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

describe("admin dashboard api", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("requests the admin dashboard summary", async () => {
    const payload: AdminDashboardResponse = {
      totalUsers: 12,
      totalDepartments: 3,
      totalTickets: 40,
      ticketsByPriority: [{ priority: "HIGH", count: 5 }],
      slaCompliance: {
        totalTrackedTickets: 10,
        responseMetCount: 4,
        responseBreachedCount: 1,
        responseComplianceRate: 80,
        resolutionMetCount: 8,
        resolutionBreachedCount: 2,
        resolutionComplianceRate: 80,
      },
    };
    mocks.get.mockResolvedValue({ data: payload });

    await expect(getAdminDashboard()).resolves.toEqual(payload);
    expect(mocks.get).toHaveBeenCalledWith("/dashboard/admin", {});
  });

  it("loads every page of system tickets in order", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: page([ticket(1), ticket(2)], 0, 2) })
      .mockResolvedValueOnce({ data: page([ticket(3)], 1, 2) });

    const tickets = await getAdminTickets();

    expect(tickets.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/tickets", {
      params: { page: 0, size: 100, sortBy: "createdAt", direction: "DESC" },
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/tickets", {
      params: { page: 1, size: 100, sortBy: "createdAt", direction: "DESC" },
    });
  });

  it("stops after a single ticket page", async () => {
    mocks.get.mockResolvedValueOnce({ data: page([ticket(1)], 0, 1) });

    await expect(getAdminTickets()).resolves.toHaveLength(1);
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("dedupes tickets repeated across pages", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: page([ticket(1), ticket(2)], 0, 2) })
      .mockResolvedValueOnce({ data: page([ticket(2), ticket(3)], 1, 2) });

    const tickets = await getAdminTickets();

    expect(tickets.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  it("propagates an abort signal to dashboard and activity requests", async () => {
    const controller = new AbortController();
    const compliance = {
      totalTrackedTickets: 0,
      responseMetCount: 0,
      responseBreachedCount: 0,
      responseComplianceRate: 100,
      resolutionMetCount: 0,
      resolutionBreachedCount: 0,
      resolutionComplianceRate: 100,
    };
    mocks.get.mockResolvedValue({
      data: {
        totalUsers: 0,
        totalDepartments: 0,
        totalTickets: 0,
        ticketsByPriority: [],
        slaCompliance: compliance,
      },
    });
    await getAdminDashboard({ signal: controller.signal });
    expect(mocks.get).toHaveBeenCalledWith("/dashboard/admin", {
      signal: controller.signal,
    });

    mocks.get.mockResolvedValue({ data: page([], 0, 1) });
    await getRecentAdminActivities({ signal: controller.signal });
    expect(mocks.get).toHaveBeenLastCalledWith("/admin/audit-logs", {
      params: { page: 0, size: 10 },
      signal: controller.signal,
    });
  });

  it("loads every page of users for active-user and actor lookups", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: page([user(1), user(2)], 0, 2) })
      .mockResolvedValueOnce({ data: page([user(3)], 1, 2) });

    const users = await getAdminUsers();

    expect(users.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/users", {
      params: { page: 0, size: 100 },
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/users", {
      params: { page: 1, size: 100 },
    });
  });

  it("dedupes users repeated across pages", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: page([user(1), user(2)], 0, 2) })
      .mockResolvedValueOnce({ data: page([user(2), user(3)], 1, 2) });

    const users = await getAdminUsers();

    expect(users.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  it("requests the most recent ten audit log entries", async () => {
    const logs: AuditLogResponse[] = [
      {
        id: 9,
        userId: 1,
        action: "TICKET_CREATED",
        entityType: "Ticket",
        entityId: 4,
        oldValue: null,
        newValue: "TKT-4",
        ipAddress: "127.0.0.1",
        createdAt: "2026-12-18T10:00:00.000Z",
      },
    ];
    mocks.get.mockResolvedValue({ data: page(logs, 0, 1) });

    await expect(getRecentAdminActivities()).resolves.toEqual(logs);
    expect(mocks.get).toHaveBeenCalledWith("/admin/audit-logs", {
      params: { page: 0, size: 10 },
    });
  });

  it("propagates request failures", async () => {
    mocks.get.mockRejectedValueOnce(new Error("Forbidden"));

    await expect(getAdminDashboard()).rejects.toThrow("Forbidden");
  });
});
