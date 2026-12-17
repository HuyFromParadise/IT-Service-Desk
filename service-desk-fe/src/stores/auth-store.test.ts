import { beforeEach, describe, expect, it } from "vitest";
import type { UserResponse } from "@/types/api";
import { useAuthStore } from "./auth-store";

const MULTI_ROLE_USER: UserResponse = {
  id: 7,
  fullName: "Multi Role",
  email: "multi@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_ADMIN", "ROLE_AGENT"],
};

describe("useAuthStore", () => {
  beforeEach(() => {
    document.cookie =
      "sd_active_role=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    useAuthStore.setState({ user: null, activeRole: null, hydrated: false });
  });

  it("sets the primary role when a user signs in", () => {
    useAuthStore.getState().setUser(MULTI_ROLE_USER);

    expect(useAuthStore.getState().user?.email).toBe("multi@company.com");
    expect(useAuthStore.getState().activeRole).toBe("ADMIN");
  });

  it("honors a server-resolved active role when hydrating a user", () => {
    useAuthStore.getState().setUser(MULTI_ROLE_USER, "AGENT");
    expect(useAuthStore.getState().activeRole).toBe("AGENT");

    useAuthStore.getState().setUser(MULTI_ROLE_USER, "MANAGER");
    expect(useAuthStore.getState().activeRole).toBe("ADMIN");
  });

  it("switches to a role the user holds and remembers it in a cookie", () => {
    useAuthStore.getState().setUser(MULTI_ROLE_USER);

    const switched = useAuthStore.getState().switchRole("AGENT");

    expect(switched).toBe(true);
    expect(useAuthStore.getState().activeRole).toBe("AGENT");
    expect(document.cookie).toContain("sd_active_role=AGENT");
  });

  it("rejects switching to a role the user does not hold", () => {
    useAuthStore.getState().setUser(MULTI_ROLE_USER);

    const switched = useAuthStore.getState().switchRole("MANAGER");

    expect(switched).toBe(false);
    expect(useAuthStore.getState().activeRole).toBe("ADMIN");
  });

  it("clears the user and active role", () => {
    useAuthStore.getState().setUser(MULTI_ROLE_USER);
    useAuthStore.getState().clear();

    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().activeRole).toBeNull();
  });
});
