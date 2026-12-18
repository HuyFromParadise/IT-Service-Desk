import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserDetailResponse } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, put: mocks.put },
}));

import { changePassword, getProfile, updateProfile } from "./api";

const PROFILE: UserDetailResponse = {
  id: 11,
  fullName: "Grace Hopper",
  email: "grace@company.com",
  status: "ACTIVE",
  departmentId: 1,
  departmentName: "IT",
  roles: ["ROLE_AGENT"],
};

describe("profile api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches the current user's profile detail", async () => {
    mocks.get.mockResolvedValueOnce({ data: PROFILE });

    await expect(getProfile(11)).resolves.toEqual(PROFILE);
    expect(mocks.get).toHaveBeenCalledWith("/users/11");
  });

  it("updates the current user's profile", async () => {
    const updated = { ...PROFILE, fullName: "Grace B. Hopper" };
    mocks.put.mockResolvedValueOnce({ data: updated });

    await expect(
      updateProfile(11, {
        fullName: "Grace B. Hopper",
        email: "grace@company.com",
        departmentId: 1,
      }),
    ).resolves.toEqual(updated);
    expect(mocks.put).toHaveBeenCalledWith("/users/11", {
      fullName: "Grace B. Hopper",
      email: "grace@company.com",
      departmentId: 1,
    });
  });

  it("stubs password changes while the backend endpoint is missing", async () => {
    await expect(
      changePassword({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword2",
        confirmPassword: "NewPassword2",
      }),
    ).resolves.toBeUndefined();
    expect(mocks.put).not.toHaveBeenCalled();
  });
});
