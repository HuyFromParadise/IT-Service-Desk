import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuditLogResponse,
  DepartmentResponse,
  UserDetailResponse,
} from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: {
    get: mocks.get,
    post: mocks.post,
    put: mocks.put,
    patch: mocks.patch,
  },
}));

import {
  createAdminUser,
  getAdminUser,
  getAdminUsers,
  getAllAuditLogs,
  getDepartments,
  getRecentUserLogs,
  updateAdminUser,
  updateAdminUserRoles,
  updateAdminUserStatus,
} from "./api";

const USER: UserDetailResponse = {
  id: 7,
  fullName: "Ada Lovelace",
  email: "ada@company.com",
  status: "ACTIVE",
  departmentId: 2,
  departmentName: "IT Operations",
  roles: ["ROLE_EMPLOYEE"],
};

const DEPARTMENT: DepartmentResponse = {
  id: 2,
  name: "IT Operations",
  description: "Ops",
  userCount: 4,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
};

function page<T>(content: T[], number: number, totalPages: number) {
  return { content, totalElements: content.length, totalPages, number };
}

function log(id: number, overrides: Partial<AuditLogResponse> = {}): AuditLogResponse {
  return {
    id,
    userId: 7,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: 7,
    oldValue: null,
    newValue: null,
    ipAddress: "127.0.0.1",
    createdAt: `2026-12-18T10:0${id}:00.000Z`,
    ...overrides,
  };
}

describe("admin users api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches all user pages sorted by id and dedupes repeated ids", async () => {
    mocks.get
      .mockResolvedValueOnce({
        data: page([USER, { ...USER, id: 8, email: "grace@company.com" }], 0, 2),
      })
      .mockResolvedValueOnce({
        data: page([{ ...USER, id: 8, email: "grace@company.com" }, { ...USER, id: 9, email: "alan@company.com" }], 1, 2),
      });

    const users = await getAdminUsers();

    expect(users.map((user) => user.id)).toEqual([7, 8, 9]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/users", {
      params: { page: 0, size: 100, sort: "id,ASC" },
      signal: undefined,
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/users", {
      params: { page: 1, size: 100, sort: "id,ASC" },
      signal: undefined,
    });
  });

  it("fetches a single user by id", async () => {
    mocks.get.mockResolvedValueOnce({ data: USER });

    await expect(getAdminUser(7)).resolves.toEqual(USER);
    expect(mocks.get).toHaveBeenCalledWith("/users/7", { signal: undefined });
  });

  it("fetches departments", async () => {
    mocks.get.mockResolvedValueOnce({ data: [DEPARTMENT] });

    await expect(getDepartments()).resolves.toEqual([DEPARTMENT]);
    expect(mocks.get).toHaveBeenCalledWith("/departments", {
      signal: undefined,
    });
  });

  it("fetches all audit log pages and dedupes by id", async () => {
    mocks.get
      .mockResolvedValueOnce({ data: page([log(2), log(1)], 0, 2) })
      .mockResolvedValueOnce({ data: page([log(1), log(3)], 1, 2) });

    const logs = await getAllAuditLogs();

    expect(logs.map((entry) => entry.id)).toEqual([2, 1, 3]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/admin/audit-logs", {
      params: { page: 0, size: 100 },
      signal: undefined,
    });
  });

  it("merges actor and entity audit logs for a user and sorts newest first", async () => {
    mocks.get
      .mockResolvedValueOnce({
        data: page([log(1, { createdAt: "2026-12-18T09:00:00.000Z" }), log(3, { createdAt: "2026-12-18T11:00:00.000Z", entityType: "User", entityId: 7 })], 0, 1),
      })
      .mockResolvedValueOnce({
        data: page([log(2, { userId: 1, action: "USER_STATUS_CHANGED", entityType: "User", entityId: 7, createdAt: "2026-12-18T10:00:00.000Z" }), log(3, { createdAt: "2026-12-18T11:00:00.000Z", entityType: "User", entityId: 7 })], 0, 1),
      });

    const logs = await getRecentUserLogs(7);

    expect(logs.map((entry) => entry.id)).toEqual([3, 2, 1]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/admin/audit-logs", {
      params: { page: 0, size: 20, userId: 7 },
      signal: undefined,
    });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/admin/audit-logs", {
      params: { page: 0, size: 20, entityType: "User", entityId: 7 },
      signal: undefined,
    });
  });

  it("creates a user with POST /users", async () => {
    mocks.post.mockResolvedValueOnce({ data: USER });
    const payload = {
      fullName: "Ada Lovelace",
      email: "ada@company.com",
      password: "Password1",
      departmentId: 2,
      roles: ["ROLE_AGENT" as const],
    };

    await expect(createAdminUser(payload)).resolves.toEqual(USER);
    expect(mocks.post).toHaveBeenCalledWith("/users", payload);
  });

  it("updates profile/department with PUT /users/{id}", async () => {
    mocks.put.mockResolvedValueOnce({ data: USER });
    const payload = {
      fullName: "Ada Lovelace",
      email: "ada@company.com",
      departmentId: 3,
    };

    await expect(updateAdminUser(7, payload)).resolves.toEqual(USER);
    expect(mocks.put).toHaveBeenCalledWith("/users/7", payload);
  });

  it("updates status with PATCH /users/{id}/status", async () => {
    const updated = { ...USER, status: "INACTIVE" as const };
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(updateAdminUserStatus(7, "INACTIVE")).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/users/7/status", {
      status: "INACTIVE",
    });
  });

  it("updates roles with PATCH /users/{id}/roles", async () => {
    const updated = { ...USER, roles: ["ROLE_AGENT" as const] };
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(
      updateAdminUserRoles(7, ["ROLE_AGENT"]),
    ).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/users/7/roles", {
      roles: ["ROLE_AGENT"],
    });
  });

  it("propagates request errors", async () => {
    const failure = new Error("User not found");
    mocks.get.mockRejectedValueOnce(failure);
    await expect(getAdminUser(999)).rejects.toBe(failure);

    mocks.get.mockRejectedValueOnce(new Error("Audit unavailable"));
    await expect(getAllAuditLogs()).rejects.toThrow("Audit unavailable");
  });
});
