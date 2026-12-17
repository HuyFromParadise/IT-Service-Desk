import { describe, expect, it } from "vitest";
import { APP_ROLES } from "@/lib/permissions";
import {
  canUseGlobalSearch,
  findActiveGroup,
  getBreadcrumbs,
  getNavigationForRole,
  getProfileHref,
  isNavLinkActive,
  navPathsForRole,
} from "./navigation";

const EXPECTED_LINKS: Record<string, Record<string, Record<string, string>>> = {
  ADMIN: {
    Dashboard: { Overview: "/admin/dashboard" },
    "User Management": {
      "All Users": "/admin/users",
      "Create User": "/admin/users/new",
    },
    "Role Management": {
      Roles: "/admin/roles",
      Permissions: "/admin/permissions",
    },
    Departments: {
      "Department List": "/admin/departments",
      "Create Department": "/admin/departments/new",
    },
    "Ticket Management": { "All Tickets": "/admin/tickets" },
    "Ticket Categories": { "Category List": "/admin/categories" },
    "SLA Management": {
      "SLA Policies": "/admin/sla",
      "SLA Performance": "/admin/sla/performance",
    },
    Notifications: { "Notification Center": "/notifications" },
    "Audit Logs": { "Activity Logs": "/admin/audit-logs" },
    Settings: {
      "General Settings": "/admin/settings",
      "Account Settings": "/account/settings",
    },
  },
  MANAGER: {
    Dashboard: { "Department Overview": "/manager/dashboard" },
    "Ticket Management": {
      "All Tickets": "/manager/tickets",
      "Unassigned Tickets": "/manager/tickets/unassigned",
      "Overdue Tickets": "/manager/tickets/overdue",
    },
    "Assignment Management": {
      "Assign Tickets": "/manager/assignments",
      "Assignment History": "/manager/assignments/history",
    },
    "Agent Management": {
      "Agent List": "/manager/agents",
      "Agent Workload": "/manager/workload",
    },
    "SLA Monitoring": {
      "SLA Overview": "/manager/sla",
      "Breached Tickets": "/manager/sla/breached",
    },
    Reports: { "Department Reports": "/manager/reports" },
    Notifications: { "Notification Center": "/notifications" },
    Profile: {
      "My Profile": "/manager/profile",
      Settings: "/account/settings",
    },
  },
  AGENT: {
    Dashboard: { "My Overview": "/agent/dashboard" },
    "My Tickets": {
      "All Assigned": "/agent/my-tickets",
      New: "/agent/my-tickets?status=NEW",
      "In Progress": "/agent/my-tickets?status=IN_PROGRESS",
    },
    "Ticket Queue": {
      "Waiting for Employee": "/agent/queue?status=WAITING_FOR_EMPLOYEE",
      Reopened: "/agent/queue?status=REOPENED",
    },
    Notifications: { "Notification Center": "/notifications" },
    Profile: {
      "My Profile": "/agent/profile",
      Settings: "/account/settings",
    },
  },
  EMPLOYEE: {
    Dashboard: { "My Overview": "/employee/dashboard" },
    "My Requests": {
      "All Requests": "/employee/my-requests",
      Open: "/employee/my-requests?status=OPEN",
      "In Progress": "/employee/my-requests?status=IN_PROGRESS",
      Resolved: "/employee/my-requests?status=RESOLVED",
    },
    "Create Ticket": { "New Support Request": "/employee/create-ticket" },
    Notifications: { "Notification Center": "/notifications" },
    Profile: {
      "My Profile": "/employee/profile",
      Settings: "/account/settings",
    },
  },
};

describe("getNavigationForRole", () => {
  it.each(APP_ROLES)("matches the spec sidebar tree for %s", (role) => {
    const groups = getNavigationForRole(role);
    const actual = Object.fromEntries(
      groups.map((group) => [
        group.label,
        Object.fromEntries(
          group.items.map((item) => [item.label, item.href]),
        ),
      ]),
    );

    expect(actual).toEqual(EXPECTED_LINKS[role]);
  });

  it("hides other roles' navigation items", () => {
    const employeeLabels = getNavigationForRole("EMPLOYEE")
      .flatMap((group) => [group.label, ...group.items.map((item) => item.label)]);
    expect(employeeLabels).not.toContain("User Management");
    expect(employeeLabels).not.toContain("Audit Logs");
    expect(employeeLabels).not.toContain("Agent List");

    const adminLabels = getNavigationForRole("ADMIN")
      .flatMap((group) => [group.label, ...group.items.map((item) => item.label)]);
    expect(adminLabels).not.toContain("My Requests");
    expect(adminLabels).not.toContain("Ticket Queue");
  });

  it("scopes role-prefixed links to the role area", () => {
    for (const role of APP_ROLES) {
      for (const path of navPathsForRole(role)) {
        const area = path.split("/")[1];
        if (["admin", "manager", "agent", "employee"].includes(area)) {
          expect(area).toBe(role.toLowerCase());
        } else {
          expect(["/notifications", "/account/settings"]).toContain(path);
        }
      }
    }
  });

  it("deduplicates paths that differ only by query string", () => {
    expect(navPathsForRole("EMPLOYEE")).toContain("/employee/my-requests");
    expect(
      navPathsForRole("EMPLOYEE").filter((path) => path === "/employee/my-requests"),
    ).toHaveLength(1);
    expect(navPathsForRole("AGENT")).not.toContain("/agent/queue?");
  });
});

describe("isNavLinkActive", () => {
  it("requires an exact pathname match", () => {
    expect(isNavLinkActive("/admin/users", "/admin/users", "")).toBe(true);
    expect(isNavLinkActive("/admin/users", "/admin/users/new", "")).toBe(false);
  });

  it("matches query-string variants only when the query is present", () => {
    expect(
      isNavLinkActive(
        "/employee/my-requests?status=OPEN",
        "/employee/my-requests",
        "",
      ),
    ).toBe(false);
    expect(
      isNavLinkActive(
        "/employee/my-requests?status=OPEN",
        "/employee/my-requests",
        "?status=OPEN",
      ),
    ).toBe(true);
    expect(
      isNavLinkActive(
        "/employee/my-requests?status=OPEN",
        "/employee/my-requests",
        "?status=OPEN&page=2",
      ),
    ).toBe(true);
    expect(
      isNavLinkActive("/employee/my-requests", "/employee/my-requests", "?status=OPEN"),
    ).toBe(false);
  });

  it("ignores trailing slashes", () => {
    expect(isNavLinkActive("/admin/users", "/admin/users/", "")).toBe(true);
  });
});

describe("findActiveGroup", () => {
  it("finds the group containing the active link", () => {
    expect(
      findActiveGroup("AGENT", "/agent/my-tickets", "?status=NEW")?.label,
    ).toBe("My Tickets");
    expect(findActiveGroup("AGENT", "/unknown", "")).toBeNull();
  });
});

describe("getBreadcrumbs", () => {
  it("returns a single crumb on the dashboard", () => {
    expect(getBreadcrumbs("ADMIN", "/admin/dashboard", "")).toEqual([
      { label: "Dashboard" },
    ]);
  });

  it("includes the group and item for multi-link groups", () => {
    expect(getBreadcrumbs("ADMIN", "/admin/users", "")).toEqual([
      { label: "Dashboard", href: "/admin/dashboard" },
      { label: "User Management" },
      { label: "All Users" },
    ]);
  });

  it("uses the group label for single-link groups", () => {
    expect(getBreadcrumbs("ADMIN", "/admin/tickets", "")).toEqual([
      { label: "Dashboard", href: "/admin/dashboard" },
      { label: "Ticket Management" },
    ]);
    expect(getBreadcrumbs("EMPLOYEE", "/notifications", "")).toEqual([
      { label: "Dashboard", href: "/employee/dashboard" },
      { label: "Notifications" },
    ]);
  });

  it("matches query-string navigation items", () => {
    expect(
      getBreadcrumbs("AGENT", "/agent/my-tickets", "?status=NEW"),
    ).toEqual([
      { label: "Dashboard", href: "/agent/dashboard" },
      { label: "My Tickets" },
      { label: "New" },
    ]);
  });

  it("falls back to the group for query-only groups with unknown or pagination queries", () => {
    expect(
      getBreadcrumbs("AGENT", "/agent/queue", "?status=UNKNOWN"),
    ).toEqual([
      { label: "Dashboard", href: "/agent/dashboard" },
      { label: "Ticket Queue" },
    ]);
    expect(findActiveGroup("AGENT", "/agent/queue", "?page=2")?.label).toBe(
      "Ticket Queue",
    );
  });

  it("handles shared account routes and unknown paths", () => {
    expect(getBreadcrumbs("MANAGER", "/account/settings", "")).toEqual([
      { label: "Dashboard", href: "/manager/dashboard" },
      { label: "Profile" },
      { label: "Settings" },
    ]);
    expect(
      getBreadcrumbs("MANAGER", "/account/change-password", ""),
    ).toEqual([
      { label: "Dashboard", href: "/manager/dashboard" },
      { label: "Change Password" },
    ]);
    expect(getBreadcrumbs("AGENT", "/agent/some-new-screen", "")).toEqual([
      { label: "Dashboard", href: "/agent/dashboard" },
      { label: "Some New Screen" },
    ]);
  });
});

describe("role helpers", () => {
  it("maps roles to profile routes", () => {
    expect(getProfileHref("EMPLOYEE")).toBe("/employee/profile");
    expect(getProfileHref("AGENT")).toBe("/agent/profile");
    expect(getProfileHref("MANAGER")).toBe("/manager/profile");
    expect(getProfileHref("ADMIN")).toBe("/admin/profile");
  });

  it("limits global search to admins and managers", () => {
    expect(canUseGlobalSearch("ADMIN")).toBe(true);
    expect(canUseGlobalSearch("MANAGER")).toBe(true);
    expect(canUseGlobalSearch("AGENT")).toBe(false);
    expect(canUseGlobalSearch("EMPLOYEE")).toBe(false);
  });
});
