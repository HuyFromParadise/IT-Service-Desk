import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryResponse } from "@/types/api";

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
  createCategory,
  getCategories,
  updateCategory,
  updateCategoryStatus,
} from "./api";

const CATEGORY: CategoryResponse = {
  id: 3,
  name: "Hardware",
  description: "Laptops",
  defaultDepartmentId: 2,
  defaultDepartmentName: "Engineering",
  active: true,
  createdAt: "2026-12-20T08:00:00.000Z",
};

describe("admin categories api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requests active categories by default and can include inactive ones", async () => {
    mocks.get.mockResolvedValue({ data: [CATEGORY] });

    await expect(getCategories()).resolves.toEqual([CATEGORY]);
    expect(mocks.get).toHaveBeenNthCalledWith(1, "/categories", {
      params: {},
      signal: undefined,
    });

    const controller = new AbortController();
    await getCategories({ includeInactive: true, signal: controller.signal });
    expect(mocks.get).toHaveBeenNthCalledWith(2, "/categories", {
      params: { includeInactive: true },
      signal: controller.signal,
    });
  });

  it("creates and updates categories with the backend payload", async () => {
    const payload = {
      name: "Hardware",
      description: "Laptops",
      defaultDepartmentId: 2,
      active: true,
    };
    mocks.post.mockResolvedValue({ data: CATEGORY });
    mocks.put.mockResolvedValue({ data: { ...CATEGORY, name: "Devices" } });

    await expect(createCategory(payload)).resolves.toEqual(CATEGORY);
    expect(mocks.post).toHaveBeenCalledWith("/categories", payload);

    await expect(
      updateCategory(3, { ...payload, name: "Devices" }),
    ).resolves.toEqual({ ...CATEGORY, name: "Devices" });
    expect(mocks.put).toHaveBeenCalledWith("/categories/3", {
      ...payload,
      name: "Devices",
    });
  });

  it("updates category status through the active query parameter", async () => {
    mocks.patch.mockResolvedValue({ data: { ...CATEGORY, active: false } });

    await expect(updateCategoryStatus(3, false)).resolves.toEqual({
      ...CATEGORY,
      active: false,
    });
    expect(mocks.patch).toHaveBeenCalledWith("/categories/3/status", null, {
      params: { active: false },
    });
  });
});
