import { describe, expect, it } from "vitest";
import type {
  ApiRole,
  AuditLogResponse,
  UserDetailResponse,
} from "@/types/api";
import {
  DEFAULT_USER_FILTERS,
  LAST_ADMIN_MESSAGE,
  LAST_ADMIN_UNVERIFIED_MESSAGE,
  USER_ROLE_OPTIONS,
  buildUserActivityRows,
  deriveUserRows,
  filterUserRows,
  hasActiveUserFilters,
  sortUserRows,
  summarizeUsers,
  toCreateUserPayload,
  validateAdminRemoval,
  validateCreateUserForm,
} from "./model";

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Admin One",
    email: "admin@company.com",
    status: "ACTIVE",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_ADMIN"],
  },
  {
    id: 2,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT", "ROLE_EMPLOYEE"],
  },
  {
    id: 3,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "INACTIVE",
    departmentId: 8,
    departmentName: "Finance",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 4,
    fullName: "Locked User",
    email: "locked@company.com",
    status: "LOCKED",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_EMPLOYEE"],
  },
];

function auditLog(
  id: number,
  overrides: Partial<AuditLogResponse> = {},
): AuditLogResponse {
  return {
    id,
    userId: 1,
    action: "USER_CREATED",
    entityType: "User",
    entityId: 2,
    oldValue: null,
    newValue: "ada@company.com",
    ipAddress: "127.0.0.1",
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

const LOGS: AuditLogResponse[] = [
  auditLog(1),
  auditLog(2, {
    userId: 2,
    action: "USER_LOGIN",
    entityId: 2,
    newValue: "ada@company.com",
    createdAt: "2026-12-18T09:00:00.000Z",
  }),
  auditLog(3, {
    userId: 2,
    action: "USER_LOGIN",
    entityId: 2,
    createdAt: "2026-12-19T09:00:00.000Z",
  }),
  auditLog(4, {
    userId: 3,
    action: "USER_REGISTERED",
    entityId: 3,
    newValue: "grace@company.com",
    createdAt: "2026-11-05T12:00:00.000Z",
  }),
];

describe("summarizeUsers", () => {
  it("counts total and status totals", () => {
    const rows = deriveUserRows(USERS, LOGS);
    expect(summarizeUsers(rows)).toEqual({
      totalUsers: 4,
      activeUsers: 2,
      inactiveUsers: 1,
      lockedUsers: 1,
    });
  });
});

describe("deriveUserRows", () => {
  it("derives account creation and latest login from audit logs", () => {
    const rows = deriveUserRows(USERS, LOGS);
    const ada = rows.find((row) => row.id === 2);
    const grace = rows.find((row) => row.id === 3);
    const locked = rows.find((row) => row.id === 4);

    expect(ada).toMatchObject({
      createdAt: "2026-12-01T08:00:00.000Z",
      lastLoginAt: "2026-12-19T09:00:00.000Z",
    });
    expect(grace).toMatchObject({
      createdAt: "2026-11-05T12:00:00.000Z",
      lastLoginAt: null,
    });
    expect(locked).toMatchObject({ createdAt: null, lastLoginAt: null });
  });

  it("does not reuse another user's creation log just because the email matches", () => {
    const rows = deriveUserRows(
      [
        USERS[1],
        {
          ...USERS[1],
          id: 5,
          fullName: "Second Ada",
          email: "ada@company.com",
        },
      ],
      LOGS,
    );

    expect(rows.find((row) => row.id === 2)?.createdAt).toBe(
      "2026-12-01T08:00:00.000Z",
    );
    expect(rows.find((row) => row.id === 5)?.createdAt).toBeNull();
  });

  it("returns roles in canonical order", () => {
    const rows = deriveUserRows([USERS[1]], []);
    expect(rows[0]?.roles).toEqual(["ROLE_EMPLOYEE", "ROLE_AGENT"]);
  });
});

describe("filterUserRows", () => {
  const rows = deriveUserRows(USERS, LOGS);

  it("matches search against name and email case-insensitively", () => {
    expect(
      filterUserRows(rows, { ...DEFAULT_USER_FILTERS, search: "ADA" }).map(
        (row) => row.id,
      ),
    ).toEqual([2]);
    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        search: "locked@company",
      }).map((row) => row.id),
    ).toEqual([4]);
  });

  it("filters by role, department, status and created date", () => {
    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        role: "ROLE_EMPLOYEE" as ApiRole,
      }).map((row) => row.id),
    ).toEqual([2, 4]);

    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        departmentId: "7",
      }).map((row) => row.id),
    ).toEqual([2]);

    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        departmentId: "none",
      }).map((row) => row.id),
    ).toEqual([1, 4]);

    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        status: "LOCKED",
      }).map((row) => row.id),
    ).toEqual([4]);

    // Grace's creation log is 2026-11-05; the filter is local-day inclusive.
    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        createdFrom: "2026-11-05",
        createdTo: "2026-11-05",
      }).map((row) => row.id),
    ).toEqual([3]);
  });

  it("combines filters and reports whether any filter is active", () => {
    expect(hasActiveUserFilters(DEFAULT_USER_FILTERS)).toBe(false);
    expect(hasActiveUserFilters({ ...DEFAULT_USER_FILTERS, search: "a" })).toBe(
      true,
    );
    expect(
      filterUserRows(rows, {
        ...DEFAULT_USER_FILTERS,
        departmentId: "7",
        status: "INACTIVE",
      }),
    ).toEqual([]);
  });
});

describe("sortUserRows", () => {
  it("sorts by name, last login and status with direction", () => {
    const rows = deriveUserRows(USERS, LOGS);

    expect(sortUserRows(rows, "fullName", "ASC").map((row) => row.id)).toEqual([
      2, 1, 3, 4,
    ]);
    expect(sortUserRows(rows, "lastLoginAt", "DESC")[0]?.id).toBe(2);
    expect(sortUserRows(rows, "status", "ASC").map((row) => row.status)).toEqual([
      "ACTIVE",
      "ACTIVE",
      "INACTIVE",
      "LOCKED",
    ]);
  });
});

describe("last-admin guard", () => {
  it("blocks deactivating the only active admin", () => {
    expect(
      validateAdminRemoval(USERS, 1, { status: "INACTIVE" }),
    ).toBe(LAST_ADMIN_MESSAGE);
  });

  it("blocks removing the admin role from the only active admin", () => {
    expect(
      validateAdminRemoval(USERS, 1, { roles: ["ROLE_EMPLOYEE"] }),
    ).toBe(LAST_ADMIN_MESSAGE);
  });

  it("allows changes when another active admin exists", () => {
    const users: UserDetailResponse[] = [
      ...USERS,
      {
        id: 5,
        fullName: "Admin Two",
        email: "admin2@company.com",
        status: "ACTIVE",
        departmentId: null,
        departmentName: null,
        roles: ["ROLE_ADMIN"],
      },
    ];

    expect(validateAdminRemoval(users, 1, { status: "INACTIVE" })).toBeNull();
    expect(
      validateAdminRemoval(users, 1, { roles: ["ROLE_EMPLOYEE"] }),
    ).toBeNull();
  });

  it("fails closed when the target is missing from the user snapshot", () => {
    expect(
      validateAdminRemoval(USERS, 999, { status: "INACTIVE" }),
    ).toBe(LAST_ADMIN_UNVERIFIED_MESSAGE);
  });

  it("ignores non-admin users, inactive admins and unrelated changes", () => {
    expect(validateAdminRemoval(USERS, 2, { status: "INACTIVE" })).toBeNull();
    expect(
      validateAdminRemoval(USERS, 1, { status: "ACTIVE" }),
    ).toBeNull();
    expect(
      validateAdminRemoval(USERS, 1, { roles: ["ROLE_ADMIN", "ROLE_MANAGER"] }),
    ).toBeNull();

    const inactiveAdmin: UserDetailResponse[] = [
      { ...USERS[0], status: "INACTIVE" },
      ...USERS.slice(1),
    ];
    expect(
      validateAdminRemoval(inactiveAdmin, 1, { status: "ACTIVE" }),
    ).toBeNull();
  });
});

describe("create user form validation", () => {
  const valid = {
    fullName: "  New Person  ",
    email: "  New.Person@Company.com ",
    invitationMethod: "temporary-password" as const,
    password: "Password1",
    confirmPassword: "Password1",
    departmentId: "7",
    roles: ["ROLE_EMPLOYEE", "ROLE_AGENT"] as ApiRole[],
  };

  it("accepts a complete form and maps the API payload", () => {
    expect(validateCreateUserForm(valid)).toEqual({});
    expect(toCreateUserPayload(valid)).toEqual({
      fullName: "New Person",
      email: "new.person@company.com",
      password: "Password1",
      departmentId: 7,
      roles: ["ROLE_EMPLOYEE", "ROLE_AGENT"],
    });
  });

  it("requires name, valid email, password, confirmation and at least one role", () => {
    const errors = validateCreateUserForm({
      fullName: " ",
      email: "not-an-email",
      invitationMethod: "temporary-password",
      password: "short",
      confirmPassword: "different",
      departmentId: "",
      roles: [],
    });

    expect(errors.fullName).toBeTruthy();
    expect(errors.email).toBeTruthy();
    expect(errors.password).toBeTruthy();
    expect(errors.confirmPassword).toBeTruthy();
    expect(errors.roles).toBeTruthy();
  });

  it("rejects unavailable email invitations and invalid department ids", () => {
    const errors = validateCreateUserForm({
      ...valid,
      invitationMethod: "email-invite",
      departmentId: "abc",
    });

    expect(errors.invitationMethod).toMatch(/not available/i);
    expect(errors.departmentId).toBeTruthy();
  });

  it("maps empty department to null and removes duplicate roles", () => {
    const payload = toCreateUserPayload({
      ...valid,
      departmentId: "",
      roles: ["ROLE_AGENT", "ROLE_AGENT"],
    });

    expect(payload.departmentId).toBeNull();
    expect(payload.roles).toEqual(["ROLE_AGENT"]);
  });

  it("exposes all backend roles as selectable options", () => {
    expect(USER_ROLE_OPTIONS.map((option) => option.value)).toEqual([
      "ROLE_USER",
      "ROLE_EMPLOYEE",
      "ROLE_AGENT",
      "ROLE_MANAGER",
      "ROLE_ADMIN",
    ]);
  });
});

describe("buildUserActivityRows", () => {
  it("maps audit entries to actor, action, entity, description and time", () => {
    const rows = buildUserActivityRows(
      [
        auditLog(1, {
          action: "USER_ROLES_CHANGED",
          oldValue: "ROLE_EMPLOYEE",
          newValue: "ROLE_AGENT,ROLE_EMPLOYEE",
          createdAt: "2026-12-18T08:00:00.000Z",
        }),
        auditLog(2, {
          userId: null,
          action: "USER_LOGIN",
          oldValue: null,
          newValue: null,
          createdAt: "2026-12-18T09:00:00.000Z",
        }),
        auditLog(3, {
          userId: 99,
          action: "USER_STATUS_CHANGED",
          oldValue: "ACTIVE",
          newValue: "INACTIVE",
          createdAt: "2026-12-18T10:00:00.000Z",
        }),
      ],
      USERS,
    );

    expect(rows.map((row) => row.id)).toEqual([3, 2, 1]);
    expect(rows[0]).toMatchObject({
      actor: "User #99",
      action: "User Status Changed",
      entity: "User #2",
      description: "ACTIVE → INACTIVE",
    });
    expect(rows[1]).toMatchObject({ actor: "System", action: "User Login" });
    expect(rows[2]).toMatchObject({
      actor: "Admin One",
      action: "User Roles Changed",
      description: "ROLE_EMPLOYEE → ROLE_AGENT,ROLE_EMPLOYEE",
    });
  });
});
