import { describe, expect, it } from "vitest";
import type {
  CategoryResponse,
  TicketResponse,
} from "@/types/api";
import {
  DEFAULT_CATEGORY_FILTERS,
  DEFAULT_CATEGORY_FORM_VALUES,
  buildCategoryRows,
  filterCategoryRows,
  mapCategoryServerError,
  sortCategoryRows,
  summarizeCategories,
  toCategoryPayload,
  validateCategoryForm,
} from "./model";

function category(
  id: number,
  overrides: Partial<CategoryResponse> = {},
): CategoryResponse {
  return {
    id,
    name: `Category ${id}`,
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

function ticket(id: number, categoryId: number | null): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId,
    categoryName: categoryId ? `Category ${categoryId}` : null,
    priority: "MEDIUM",
    status: "CLOSED",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 2,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: "N/A",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
    resolvedAt: null,
    closedAt: "2026-12-02T10:00:00.000Z",
  };
}

const CATEGORIES: CategoryResponse[] = [
  category(1, {
    name: "Hardware",
    description: "Laptops and monitors",
    defaultDepartmentId: 2,
    defaultDepartmentName: "Engineering",
  }),
  category(2, {
    name: "Legacy",
    description: "Retired systems",
    active: false,
    createdAt: "2026-11-01T08:00:00.000Z",
  }),
  category(3, { name: "Network", createdAt: "2026-12-05T08:00:00.000Z" }),
];

const TICKETS = [
  ticket(1, 1),
  ticket(2, 1),
  ticket(3, 2),
  ticket(4, null),
];

describe("buildCategoryRows", () => {
  it("derives total referencing ticket counts including historical tickets", () => {
    const rows = buildCategoryRows(CATEGORIES, TICKETS);
    expect(rows.map((row) => [row.name, row.ticketCount])).toEqual([
      ["Hardware", 2],
      ["Legacy", 1],
      ["Network", 0],
    ]);
  });
});

describe("summarizeCategories", () => {
  it("summarizes categories and categorized tickets", () => {
    const rows = buildCategoryRows(CATEGORIES, TICKETS);
    expect(summarizeCategories(rows)).toEqual({
      totalCategories: 3,
      activeCategories: 2,
      inactiveCategories: 1,
      categorizedTickets: 3,
    });
  });
});

describe("filterCategoryRows", () => {
  it("filters by search and status", () => {
    const rows = buildCategoryRows(CATEGORIES, TICKETS);
    expect(
      filterCategoryRows(rows, {
        ...DEFAULT_CATEGORY_FILTERS,
        search: "laptops",
      }).map((row) => row.id),
    ).toEqual([1]);
    expect(
      filterCategoryRows(rows, {
        ...DEFAULT_CATEGORY_FILTERS,
        status: "INACTIVE",
      }).map((row) => row.id),
    ).toEqual([2]);
  });
});

describe("sortCategoryRows", () => {
  it("sorts by name, ticket count, status and created date", () => {
    const rows = buildCategoryRows(CATEGORIES, TICKETS);
    expect(sortCategoryRows(rows, "name", "ASC").map((row) => row.id)).toEqual([
      1, 2, 3,
    ]);
    expect(
      sortCategoryRows(rows, "ticketCount", "DESC").map((row) => row.id),
    ).toEqual([1, 2, 3]);
    expect(
      sortCategoryRows(rows, "createdAt", "DESC").map((row) => row.id),
    ).toEqual([3, 1, 2]);
    expect(
      sortCategoryRows(rows, "status", "ASC").map((row) => row.id),
    ).toEqual([1, 3, 2]);
  });
});

describe("validateCategoryForm", () => {
  it("requires a unique case-insensitive name and validates limits", () => {
    expect(
      validateCategoryForm(DEFAULT_CATEGORY_FORM_VALUES, { existing: [] }),
    ).toMatchObject({ name: "Category name is required." });

    expect(
      validateCategoryForm(
        { ...DEFAULT_CATEGORY_FORM_VALUES, name: "  hardware " },
        { existing: CATEGORIES },
      ).name,
    ).toBe("A category with this name already exists.");

    expect(
      validateCategoryForm(
        { ...DEFAULT_CATEGORY_FORM_VALUES, name: "Hardware" },
        { existing: CATEGORIES, editingId: 1 },
      ),
    ).toEqual({});

    expect(
      validateCategoryForm(
        {
          ...DEFAULT_CATEGORY_FORM_VALUES,
          name: "Hardware",
          description: "x".repeat(501),
          defaultDepartmentId: "not-a-number",
        },
        { existing: [], editingId: 1 },
      ),
    ).toMatchObject({
      description: "Description must be 500 characters or fewer.",
      defaultDepartmentId: "Select a valid department.",
    });
  });
});

describe("toCategoryPayload", () => {
  it("trims fields, converts status to active and preserves a department", () => {
    expect(
      toCategoryPayload({
        name: "  Hardware ",
        description: "  Laptops  ",
        defaultDepartmentId: "2",
        status: "INACTIVE",
      }),
    ).toEqual({
      name: "Hardware",
      description: "Laptops",
      defaultDepartmentId: 2,
      active: false,
    });

    expect(
      toCategoryPayload({
        name: "Network",
        description: "   ",
        defaultDepartmentId: "",
        status: "ACTIVE",
      }),
    ).toEqual({
      name: "Network",
      description: undefined,
      defaultDepartmentId: null,
      active: true,
    });
  });
});

describe("mapCategoryServerError", () => {
  it("maps a backend duplicate-name error onto the name field", () => {
    const result = mapCategoryServerError({
      status: 400,
      message: "Category already exists: Hardware",
      fieldErrors: {},
    });
    expect(result.fieldErrors.name).toBe(
      "Category already exists: Hardware",
    );
    expect(result.message).toBe("Category already exists: Hardware");
  });

  it("maps validation errors onto known fields", () => {
    const result = mapCategoryServerError({
      status: 400,
      message: "Validation failed",
      fieldErrors: {
        name: "Name is required",
        active: "Active is required",
        unknown: "Ignored",
      },
    });
    expect(result.fieldErrors).toEqual({
      name: "Name is required",
      status: "Active is required",
    });
  });
});
