import { describe, expect, it } from "vitest";
import {
  canAccessPath,
  defaultRouteFor,
  postLoginRoute,
  primaryRole,
  resolveActiveRole,
  safeNextPath,
  toAppRoles,
} from "./permissions";

describe("toAppRoles", () => {
  it("strips the ROLE_ prefix and sorts by privilege", () => {
    expect(
      toAppRoles(["ROLE_AGENT", "ROLE_ADMIN", "ROLE_MANAGER"]),
    ).toEqual(["ADMIN", "MANAGER", "AGENT"]);
  });

  it("maps the legacy ROLE_USER to EMPLOYEE", () => {
    expect(toAppRoles(["ROLE_USER"])).toEqual(["EMPLOYEE"]);
  });

  it("deduplicates roles and ignores unknown values", () => {
    expect(
      toAppRoles(["ROLE_AGENT", "ROLE_AGENT", "ROLE_SUPERUSER", "ADMIN"]),
    ).toEqual(["ADMIN", "AGENT"]);
  });

  it("returns an empty list for no roles", () => {
    expect(toAppRoles([])).toEqual([]);
  });
});

describe("primaryRole", () => {
  it("returns the highest-privilege role", () => {
    expect(primaryRole(["ROLE_EMPLOYEE", "ROLE_MANAGER"])).toBe("MANAGER");
  });

  it("falls back to EMPLOYEE when nothing is known", () => {
    expect(primaryRole([])).toBe("EMPLOYEE");
  });
});

describe("defaultRouteFor", () => {
  it("maps each role to its dashboard", () => {
    expect(defaultRouteFor("ADMIN")).toBe("/admin/dashboard");
    expect(defaultRouteFor("MANAGER")).toBe("/manager/dashboard");
    expect(defaultRouteFor("AGENT")).toBe("/agent/dashboard");
    expect(defaultRouteFor("EMPLOYEE")).toBe("/employee/dashboard");
  });
});

describe("resolveActiveRole", () => {
  it("honors a valid active role", () => {
    expect(resolveActiveRole(["ROLE_ADMIN", "ROLE_AGENT"], "AGENT")).toBe(
      "AGENT",
    );
  });

  it("ignores an active role the user does not hold", () => {
    expect(resolveActiveRole(["ROLE_AGENT"], "ADMIN")).toBe("AGENT");
  });

  it("falls back to the primary role when the cookie is missing", () => {
    expect(resolveActiveRole(["ROLE_MANAGER", "ROLE_AGENT"], null)).toBe(
      "MANAGER",
    );
  });
});

describe("canAccessPath", () => {
  it("allows owners of the matching role", () => {
    expect(canAccessPath(["ROLE_ADMIN"], "/admin/users", "ADMIN")).toBe(true);
    expect(canAccessPath(["ROLE_MANAGER"], "/manager/tickets", "MANAGER")).toBe(
      true,
    );
    expect(canAccessPath(["ROLE_AGENT"], "/agent/queue", "AGENT")).toBe(true);
    expect(
      canAccessPath(["ROLE_EMPLOYEE"], "/employee/my-requests", "EMPLOYEE"),
    ).toBe(true);
  });

  it("rejects users without the matching active role", () => {
    expect(canAccessPath(["ROLE_EMPLOYEE"], "/admin/users", "EMPLOYEE")).toBe(
      false,
    );
    expect(canAccessPath(["ROLE_AGENT"], "/manager/sla", "AGENT")).toBe(false);
  });

  it("applies the active role for multi-role users", () => {
    const roles = ["ROLE_ADMIN", "ROLE_AGENT"];
    expect(canAccessPath(roles, "/admin/users", "AGENT")).toBe(false);
    expect(canAccessPath(roles, "/agent/queue", "AGENT")).toBe(true);
    expect(canAccessPath(roles, "/admin/users", "ADMIN")).toBe(true);
  });

  it("treats non-role-prefixed paths as public", () => {
    expect(canAccessPath([], "/notifications", "EMPLOYEE")).toBe(true);
    expect(canAccessPath([], "/login", "EMPLOYEE")).toBe(true);
  });
});

describe("safeNextPath", () => {
  it("accepts in-app paths with query strings", () => {
    expect(safeNextPath("/employee/my-requests?page=2")).toBe(
      "/employee/my-requests?page=2",
    );
  });

  it("rejects external, protocol-relative and auth paths", () => {
    expect(safeNextPath("https://evil.example.com")).toBeNull();
    expect(safeNextPath("//evil.example.com")).toBeNull();
    expect(safeNextPath("/\\evil.example.com")).toBeNull();
    expect(safeNextPath("/login")).toBeNull();
    expect(safeNextPath("/register?next=/")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});

describe("postLoginRoute", () => {
  it("uses the next path when the role may access it", () => {
    expect(
      postLoginRoute(["ROLE_EMPLOYEE"], "/employee/my-requests?page=2"),
    ).toBe("/employee/my-requests?page=2");
  });

  it("falls back to the role dashboard for an unauthorized path", () => {
    expect(postLoginRoute(["ROLE_EMPLOYEE"], "/admin/users")).toBe(
      "/employee/dashboard",
    );
  });

  it("falls back to the role dashboard when next is missing", () => {
    expect(postLoginRoute(["ROLE_AGENT"], null)).toBe("/agent/dashboard");
  });
});
