import { describe, expect, it } from "vitest";
import { API_ROLES, type ApiRole, type UserDetailResponse } from "@/types/api";
import {
  PERMISSION_GROUPS,
  ROLE_DESCRIPTIONS,
  buildRoleRows,
  getRoleAssignedUsers,
  isApiRole,
  roleHasPermission,
} from "./model";

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Admin One",
    email: "admin@company.com",
    status: "ACTIVE",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_ADMIN", "ROLE_EMPLOYEE"],
  },
  {
    id: 2,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 3,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT", "ROLE_EMPLOYEE"],
  },
  {
    id: 4,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "INACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
];

describe("role permission metadata", () => {
  it("lists every permission group from the specification", () => {
    expect(PERMISSION_GROUPS.map((group) => group.label)).toEqual([
      "User Management",
      "Department Management",
      "Ticket Management",
      "Ticket Assignment",
      "Ticket Status Management",
      "Comment Management",
      "Attachment Management",
      "SLA Management",
      "Dashboard Access",
      "Audit Log Access",
      "System Settings",
    ]);
  });

  it("grants the administrator every permission group", () => {
    for (const group of PERMISSION_GROUPS) {
      expect(roleHasPermission("ROLE_ADMIN", group.id)).toBe(true);
    }
  });

  it("keeps sensitive groups away from agents and employees", () => {
    expect(roleHasPermission("ROLE_AGENT", "ticket-management")).toBe(true);
    expect(roleHasPermission("ROLE_AGENT", "ticket-status-management")).toBe(
      true,
    );
    expect(roleHasPermission("ROLE_AGENT", "user-management")).toBe(false);
    expect(roleHasPermission("ROLE_AGENT", "audit-log-access")).toBe(false);
    expect(roleHasPermission("ROLE_AGENT", "system-settings")).toBe(false);
    expect(roleHasPermission("ROLE_EMPLOYEE", "ticket-assignment")).toBe(
      false,
    );
    expect(roleHasPermission("ROLE_EMPLOYEE", "comment-management")).toBe(
      true,
    );
  });

  it("describes every API role", () => {
    for (const role of API_ROLES) {
      expect(ROLE_DESCRIPTIONS[role].length).toBeGreaterThan(10);
    }
  });
});

describe("buildRoleRows", () => {
  it("keeps canonical order and derives assigned user counts", () => {
    const rows = buildRoleRows(USERS);

    expect(rows.map((row) => row.role)).toEqual([...API_ROLES]);
    expect(rows.find((row) => row.role === "ROLE_AGENT")).toMatchObject({
      label: "Agent",
      assignedCount: 2,
      createdAt: null,
    });
    expect(rows.find((row) => row.role === "ROLE_MANAGER")?.assignedCount).toBe(
      1,
    );
    expect(rows.find((row) => row.role === "ROLE_ADMIN")?.assignedCount).toBe(1);
    expect(rows.find((row) => row.role === "ROLE_USER")?.assignedCount).toBe(0);
  });

  it("returns a zero count when there are no users", () => {
    const rows = buildRoleRows([]);
    expect(rows).toHaveLength(API_ROLES.length);
    expect(rows.every((row) => row.assignedCount === 0)).toBe(true);
  });
});

describe("getRoleAssignedUsers", () => {
  it("filters users by role and sorts by name", () => {
    const agents = getRoleAssignedUsers(USERS, "ROLE_AGENT");
    expect(agents.map((user) => user.fullName)).toEqual([
      "Ada Lovelace",
      "Alan Turing",
    ]);
  });
});

describe("isApiRole", () => {
  it("accepts only known role values", () => {
    expect(isApiRole("ROLE_ADMIN")).toBe(true);
    expect(isApiRole("ADMIN")).toBe(false);
    expect(isApiRole("ROLE_UNKNOWN")).toBe(false);
    expect(isApiRole(null)).toBe(false);
  });

  it("narrows values to ApiRole", () => {
    const value: string = "ROLE_MANAGER";
    if (isApiRole(value)) {
      const role: ApiRole = value;
      expect(role).toBe("ROLE_MANAGER");
    }
  });
});
