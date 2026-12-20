import { describe, expect, it } from "vitest";
import type {
  DepartmentResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import {
  DEFAULT_DEPARTMENT_FILTERS,
  buildDepartmentRows,
  deriveDepartmentCode,
  filterDepartmentMembers,
  filterDepartmentRows,
  filterDepartmentTickets,
  hasActiveDepartmentFilters,
  mapDepartmentServerError,
  normalizeDepartmentCode,
  sortDepartmentRows,
  summarizeDepartments,
  toDepartmentPayload,
  validateDepartmentCode,
  validateDepartmentForm,
} from "./model";

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 1,
    name: "Engineering",
    description: "Builds the product",
    userCount: 3,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
  {
    id: 2,
    name: "Human Resources",
    description: null,
    userCount: 1,
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
  },
];

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 2,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_AGENT", "ROLE_EMPLOYEE"],
  },
  {
    id: 3,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "INACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_EMPLOYEE"],
  },
  {
    id: 4,
    fullName: "Katherine Johnson",
    email: "katherine@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Human Resources",
    roles: ["ROLE_MANAGER", "ROLE_AGENT"],
  },
];

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `TKT-${id}`,
    title: `Ticket ${id}`,
    description: "Description",
    categoryId: null,
    categoryName: null,
    priority: "MEDIUM",
    status: "OPEN",
    createdById: 1,
    createdByName: "Grace Hopper",
    assignedToId: 2,
    assignedToName: "Ada Lovelace",
    departmentId: 1,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: "N/A",
    createdAt: `2026-12-1${id}T08:00:00.000Z`,
    updatedAt: `2026-12-1${id}T09:00:00.000Z`,
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, { status: "OPEN" }),
  ticket(2, { status: "RESOLVED", resolvedAt: "2026-12-12T08:00:00.000Z" }),
  ticket(3, { status: "CLOSED", closedAt: "2026-12-13T08:00:00.000Z" }),
  ticket(4, { status: "IN_PROGRESS", departmentId: 2, departmentName: "Human Resources" }),
  ticket(5, { status: "NEW", departmentId: null, departmentName: null }),
  ticket(6, { status: "CANCELLED" }),
];

describe("deriveDepartmentCode", () => {
  it("derives a stable uppercase code from the department name", () => {
    expect(deriveDepartmentCode("Engineering")).toBe("ENGINEERING");
    expect(deriveDepartmentCode(" IT Operations ")).toBe("IT-OPERATIONS");
    expect(deriveDepartmentCode("Customer Success & Support")).toBe(
      "CUSTOMER-SUCCESS-SUP",
    );
    expect(deriveDepartmentCode("Café Ops")).toBe("CAFE-OPS");
    expect(deriveDepartmentCode("!!!")).toBe("DEPT");
  });

  it("normalizes codes for comparison", () => {
    expect(normalizeDepartmentCode("  it-ops  ")).toBe("IT-OPS");
  });
});

describe("validateDepartmentCode", () => {
  it("requires 1-20 unambiguous characters", () => {
    expect(validateDepartmentCode("")).toBe("Department code is required.");
    expect(validateDepartmentCode("A")).toBeNull();
    expect(validateDepartmentCode("IT-OPS")).toBeNull();
    expect(validateDepartmentCode("A".repeat(20))).toBeNull();
    expect(validateDepartmentCode("A".repeat(21))).toMatch(/20/);
    expect(validateDepartmentCode("-OOPS")).toMatch(/uppercase/);
    expect(validateDepartmentCode("IT OPS")).toMatch(/uppercase/);
  });
});

describe("buildDepartmentRows", () => {
  it("derives members, agents, managers and ticket counts", () => {
    const rows = buildDepartmentRows(DEPARTMENTS, USERS, TICKETS);
    const engineering = rows.find((row) => row.id === 1);
    const hr = rows.find((row) => row.id === 2);

    expect(engineering).toMatchObject({
      code: "ENGINEERING",
      status: "ACTIVE",
      memberCount: 3,
      agentCount: 1,
      activeTicketCount: 1,
      resolvedTicketCount: 2,
    });
    expect(engineering?.managers.map((manager) => manager.id)).toEqual([1]);
    expect(hr).toMatchObject({
      code: "HUMAN-RESOURCES",
      memberCount: 1,
      agentCount: 1,
      activeTicketCount: 1,
      resolvedTicketCount: 0,
    });
  });

  it("applies browser-local code and status overrides", () => {
    const rows = buildDepartmentRows(DEPARTMENTS, USERS, TICKETS, {
      codes: { "1": "eng-custom" },
      statuses: { "1": "INACTIVE" },
    });

    expect(rows.find((row) => row.id === 1)).toMatchObject({
      code: "ENG-CUSTOM",
      status: "INACTIVE",
    });
    expect(rows.find((row) => row.id === 2)?.status).toBe("ACTIVE");
  });

  it("counts only members in the user snapshot so count and table agree", () => {
    const rows = buildDepartmentRows(DEPARTMENTS, USERS.slice(0, 1), TICKETS);
    expect(rows.find((row) => row.id === 2)?.memberCount).toBe(0);
  });
});

describe("department filters and sorting", () => {
  const rows = buildDepartmentRows(DEPARTMENTS, USERS, TICKETS, {
    codes: { "1": "ENG" },
    statuses: { "1": "INACTIVE" },
  });

  it("filters by search, status and manager", () => {
    expect(
      filterDepartmentRows(rows, {
        ...DEFAULT_DEPARTMENT_FILTERS,
        search: "eng",
      }).map((row) => row.id),
    ).toEqual([1]);

    expect(
      filterDepartmentRows(rows, {
        ...DEFAULT_DEPARTMENT_FILTERS,
        status: "ACTIVE",
      }).map((row) => row.id),
    ).toEqual([2]);

    expect(
      filterDepartmentRows(rows, {
        ...DEFAULT_DEPARTMENT_FILTERS,
        managerId: "4",
      }).map((row) => row.id),
    ).toEqual([2]);

    expect(
      filterDepartmentRows(rows, {
        ...DEFAULT_DEPARTMENT_FILTERS,
        managerId: "none",
      }).map((row) => row.id),
    ).toEqual([]);
  });

  it("detects active filters", () => {
    expect(hasActiveDepartmentFilters(DEFAULT_DEPARTMENT_FILTERS)).toBe(false);
    expect(
      hasActiveDepartmentFilters({
        ...DEFAULT_DEPARTMENT_FILTERS,
        search: "eng",
      }),
    ).toBe(true);
  });

  it("sorts by counts, name and status with a stable id tie-breaker", () => {
    expect(
      sortDepartmentRows(rows, "memberCount", "DESC").map((row) => row.id),
    ).toEqual([1, 2]);
    expect(
      sortDepartmentRows(rows, "name", "ASC").map((row) => row.id),
    ).toEqual([1, 2]);
    expect(
      sortDepartmentRows(rows, "status", "ASC").map((row) => row.id),
    ).toEqual([2, 1]);
  });

  it("summarizes active departments and tickets", () => {
    expect(summarizeDepartments(rows)).toEqual({
      totalDepartments: 2,
      activeDepartments: 1,
      inactiveDepartments: 1,
      totalMembers: 4,
      activeTickets: 2,
    });
  });
});

describe("validateDepartmentForm", () => {
  const existing = buildDepartmentRows(DEPARTMENTS, USERS, TICKETS);

  function values(overrides: Partial<Parameters<typeof validateDepartmentForm>[0]> = {}) {
    return {
      name: "Engineer Ops",
      code: "ENGINEER-OPS",
      description: "A new team",
      managerId: "",
      status: "ACTIVE" as const,
      ...overrides,
    };
  }

  it("accepts a unique department", () => {
    expect(validateDepartmentForm(values(), { existing })).toEqual({});
  });

  it("surfaces a duplicate code inline", () => {
    const errors = validateDepartmentForm(values({ code: "engineering" }), {
      existing,
    });
    expect(errors.code).toBe("Department code is already in use.");
  });

  it("surfaces a duplicate name inline", () => {
    const errors = validateDepartmentForm(values({ name: "engineering" }), {
      existing,
    });
    expect(errors.name).toBe("A department with this name already exists.");
  });

  it("ignores the department being edited when checking uniqueness", () => {
    expect(
      validateDepartmentForm(
        values({ name: "Engineering", code: "ENGINEERING" }),
        { existing, editingId: 1 },
      ),
    ).toEqual({});
  });

  it("validates required and bounded fields", () => {
    const errors = validateDepartmentForm(
      values({
        name: " ",
        code: "",
        description: "x".repeat(501),
        managerId: "abc",
      }),
      { existing },
    );
    expect(errors.name).toBe("Department name is required.");
    expect(errors.code).toBe("Department code is required.");
    expect(errors.description).toMatch(/500/);
    expect(errors.managerId).toBe("Select a valid manager.");
  });
});

describe("toDepartmentPayload", () => {
  it("trims fields and omits a blank description", () => {
    expect(
      toDepartmentPayload({
        name: "  IT Ops ",
        code: "it-ops",
        description: "  ",
        managerId: "2",
        status: "ACTIVE",
      }),
    ).toEqual({ name: "IT Ops" });
  });

  it("keeps a provided description", () => {
    expect(
      toDepartmentPayload({
        name: "IT Ops",
        code: "IT-OPS",
        description: " Runs support ",
        managerId: "",
        status: "INACTIVE",
      }),
    ).toEqual({ name: "IT Ops", description: "Runs support" });
  });
});

describe("mapDepartmentServerError", () => {
  it("maps duplicate-name server errors onto the name field", () => {
    const result = mapDepartmentServerError({
      status: 400,
      message: "Department already exists: Engineering",
      fieldErrors: {},
    });
    expect(result.fieldErrors.name).toBe(
      "Department already exists: Engineering",
    );
    expect(result.message).toBe("Department already exists: Engineering");
  });

  it("maps normalized validation errors onto known fields", () => {
    const result = mapDepartmentServerError({
      status: 400,
      message: "Validation failed",
      fieldErrors: { description: "too long", unknown: "ignored" },
    });
    expect(result.fieldErrors).toEqual({ description: "too long" });
    expect(result.message).toBe("Validation failed");
  });

  it("leaves unrelated failures as a form-level message", () => {
    const result = mapDepartmentServerError(new Error("Server unavailable"));
    expect(result.fieldErrors).toEqual({});
    expect(result.message).toBe("Something went wrong. Please try again.");
  });
});

describe("department detail helpers", () => {
  it("lists members sorted by name", () => {
    expect(
      filterDepartmentMembers(USERS, 1).map((user) => user.fullName),
    ).toEqual(["Ada Lovelace", "Alan Turing", "Grace Hopper"]);
  });

  it("lists department tickets newest first", () => {
    expect(filterDepartmentTickets(TICKETS, 1).map((entry) => entry.id)).toEqual(
      [6, 3, 2, 1],
    );
  });
});
