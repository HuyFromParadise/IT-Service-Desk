import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DepartmentResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, post: mocks.post, put: mocks.put },
}));

import {
  createDepartment,
  getDepartment,
  getDepartments,
  updateDepartment,
} from "./api";

const DEPARTMENT: DepartmentResponse = {
  id: 2,
  name: "IT Operations",
  description: "Ops",
  userCount: 4,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
};

describe("admin departments api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches all departments", async () => {
    mocks.get.mockResolvedValueOnce({ data: [DEPARTMENT] });

    await expect(getDepartments()).resolves.toEqual([DEPARTMENT]);
    expect(mocks.get).toHaveBeenCalledWith("/departments", {
      signal: undefined,
    });
  });

  it("fetches one department by id", async () => {
    mocks.get.mockResolvedValueOnce({ data: DEPARTMENT });

    await expect(getDepartment(2)).resolves.toEqual(DEPARTMENT);
    expect(mocks.get).toHaveBeenCalledWith("/departments/2", {
      signal: undefined,
    });
  });

  it("creates a department", async () => {
    mocks.post.mockResolvedValueOnce({ data: DEPARTMENT });

    await expect(
      createDepartment({ name: "IT Operations", description: "Ops" }),
    ).resolves.toEqual(DEPARTMENT);
    expect(mocks.post).toHaveBeenCalledWith("/departments", {
      name: "IT Operations",
      description: "Ops",
    });
  });

  it("updates a department", async () => {
    mocks.put.mockResolvedValueOnce({ data: DEPARTMENT });

    await expect(
      updateDepartment(2, { name: "IT Operations" }),
    ).resolves.toEqual(DEPARTMENT);
    expect(mocks.put).toHaveBeenCalledWith("/departments/2", {
      name: "IT Operations",
    });
  });
});
