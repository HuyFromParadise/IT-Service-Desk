import { describe, expect, it } from "vitest";
import type {
  SlaPolicyRequest,
  SlaPolicyResponse,
  TicketResponse,
} from "@/types/api";
import {
  buildSlaBreachTrend,
  buildSlaDepartmentCompliance,
  buildSlaPriorityCompliance,
  filterSlaPerformanceTickets,
  sortSlaPerformanceTickets,
  DEFAULT_SLA_POLICY_FILTERS,
  DEFAULT_SLA_POLICY_FORM_VALUES,
  EMPTY_SLA_PERFORMANCE_FILTERS,
  SLA_FIXED_POLICY_DEFAULTS,
  SLA_POLICY_FILTER_KEYS,
  filterSlaPolicies,
  formatDuration,
  formatDurationHumanized,
  formatDurationPreview,
  mapSlaPolicyServerError,
  parseDuration,
  sortSlaPolicies,
  summarizeSlaPolicies,
  toSlaPolicyFormValues,
  toSlaPolicyPayload,
  toSlaPolicyStatusPayload,
  validateSlaPolicyForm,
  type SlaPolicyFormValues,
} from "./model";

const POLICIES: SlaPolicyResponse[] = [
  {
    id: 1,
    name: "Critical 24/7",
    priority: "CRITICAL",
    firstResponseMinutes: 15,
    resolutionMinutes: 240,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
    name: "High priority",
    priority: "HIGH",
    firstResponseMinutes: 60,
    resolutionMinutes: 480,
    active: true,
    createdAt: "2026-12-02T08:00:00.000Z",
    updatedAt: "2026-12-02T08:00:00.000Z",
  },
  {
    id: 3,
    name: "Legacy low",
    priority: "LOW",
    firstResponseMinutes: 480,
    resolutionMinutes: 1440,
    active: false,
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
  },
];

describe("SLA duration parsing and formatting", () => {
  it("parses minutes, hours, days and combined durations", () => {
    expect(parseDuration("4h")).toEqual({ minutes: 240, error: null });
    expect(parseDuration("90m")).toEqual({ minutes: 90, error: null });
    expect(parseDuration("1d")).toEqual({ minutes: 1440, error: null });
    expect(parseDuration("1d 4h")).toEqual({ minutes: 1680, error: null });
    expect(parseDuration("2H30M")).toEqual({ minutes: 150, error: null });
    expect(parseDuration("  45M ")).toEqual({ minutes: 45, error: null });
  });

  it("rejects empty, zero, decimal, unknown-unit and malformed durations", () => {
    for (const value of [
      "",
      "   ",
      "0m",
      "1.5h",
      "4x",
      "-2h",
      "1h 30",
      "abc",
    ]) {
      const result = parseDuration(value);
      expect(result.minutes).toBeNull();
      expect(result.error).toBeTruthy();
    }
  });

  it("round-trips formatted durations through the parser", () => {
    for (const minutes of [1, 30, 60, 90, 240, 480, 540, 1440, 1500, 2880]) {
      const formatted = formatDuration(minutes);
      expect(parseDuration(formatted)).toEqual({ minutes, error: null });
    }
    expect(formatDuration(90)).toBe("1h 30m");
    expect(formatDuration(1440)).toBe("1d");
    expect(formatDuration(1500)).toBe("1d 1h");
    expect(formatDuration(480)).toBe("8h");
  });

  it("renders humanized labels and integer-minute previews", () => {
    expect(formatDurationHumanized(60)).toBe("1 hour");
    expect(formatDurationHumanized(240)).toBe("4 hours");
    expect(formatDurationHumanized(1500)).toBe("1 day 1 hour");
    expect(formatDurationPreview(240)).toBe("4 hours (240 minutes)");
    expect(formatDurationPreview(1)).toBe("1 minute (1 minute)");
  });
});

describe("SLA policy form validation and payloads", () => {
  const existing = POLICIES.map((policy) => ({
    id: policy.id,
    priority: policy.priority,
  }));

  it("requires name, valid durations and resolution >= first response", () => {
    const errors = validateSlaPolicyForm(
      {
        ...DEFAULT_SLA_POLICY_FORM_VALUES,
        name: " ",
        firstResponse: "2h",
        resolution: "1h",
      },
      { existing: [] },
    );
    expect(errors.name).toMatch(/required/i);
    expect(errors.resolution).toMatch(/greater than or equal/i);

    const invalidDurations = validateSlaPolicyForm(
      {
        ...DEFAULT_SLA_POLICY_FORM_VALUES,
        name: "Policy",
        firstResponse: "soon",
        resolution: "1.5h",
      },
      { existing: [] },
    );
    expect(invalidDurations.firstResponse).toBeTruthy();
    expect(invalidDurations.resolution).toBeTruthy();
  });

  it("blocks a duplicate priority on create and edit to another policy", () => {
    const createErrors = validateSlaPolicyForm(
      {
        name: "Another critical",
        priority: "CRITICAL",
        firstResponse: "15m",
        resolution: "2h",
        active: "ACTIVE",
      },
      { existing },
    );
    expect(createErrors.priority).toMatch(/already exists/i);

    const editErrors = validateSlaPolicyForm(
      {
        name: "High priority",
        priority: "CRITICAL",
        firstResponse: "1h",
        resolution: "4h",
        active: "ACTIVE",
      },
      { existing, editingId: 2 },
    );
    expect(editErrors.priority).toMatch(/already exists/i);

    const selfEdit = validateSlaPolicyForm(
      {
        name: "High priority",
        priority: "HIGH",
        firstResponse: "1h",
        resolution: "4h",
        active: "ACTIVE",
      },
      { existing, editingId: 2 },
    );
    expect(selfEdit).toEqual({});
  });

  it("rejects names longer than 100 characters", () => {
    const errors = validateSlaPolicyForm(
      {
        name: "x".repeat(101),
        priority: "MEDIUM",
        firstResponse: "1h",
        resolution: "2h",
        active: "ACTIVE",
      },
      { existing: [] },
    );
    expect(errors.name).toMatch(/100 characters/i);
  });

  it("maps form values to the backend request and back", () => {
    const values: SlaPolicyFormValues = {
      name: "  Medium policy ",
      priority: "MEDIUM",
      firstResponse: "30m",
      resolution: "1d 4h",
      active: "INACTIVE",
    };
    const payload: SlaPolicyRequest = toSlaPolicyPayload(values);
    expect(payload).toEqual({
      name: "Medium policy",
      priority: "MEDIUM",
      firstResponseMinutes: 30,
      resolutionMinutes: 1680,
      active: false,
    });

    const formValues = toSlaPolicyFormValues(POLICIES[1]);
    expect(formValues).toEqual({
      name: "High priority",
      priority: "HIGH",
      firstResponse: "1h",
      resolution: "8h",
      active: "ACTIVE",
    });
    expect(toSlaPolicyStatusPayload(POLICIES[1], false)).toEqual({
      name: "High priority",
      priority: "HIGH",
      firstResponseMinutes: 60,
      resolutionMinutes: 480,
      active: false,
    });
  });

  it("maps backend validation and business errors onto form fields", () => {
    expect(
      mapSlaPolicyServerError({
        status: 400,
        message:
          "Resolution minutes must be greater than or equal to first response minutes",
        fieldErrors: {},
      }),
    ).toMatchObject({
      message: /Resolution minutes/,
      fieldErrors: { resolution: expect.stringMatching(/Resolution minutes/) },
    });

    expect(
      mapSlaPolicyServerError({
        status: 400,
        message: "Another SLA policy already exists for priority: HIGH",
        fieldErrors: {},
      }).fieldErrors.priority,
    ).toMatch(/already exists/i);

    expect(
      mapSlaPolicyServerError({
        status: 400,
        message: "Validation failed",
        fieldErrors: {
          firstResponseMinutes: "must be greater than or equal to 1",
          resolutionMinutes: "must be greater than or equal to 1",
        },
      }).fieldErrors,
    ).toEqual({
      firstResponse: "must be greater than or equal to 1",
      resolution: "must be greater than or equal to 1",
    });
  });
});

describe("SLA policy list helpers", () => {
  it("exposes fixed backend defaults for the unsupported form fields", () => {
    expect(SLA_FIXED_POLICY_DEFAULTS.calendarType).toMatch(/business/i);
    expect(SLA_FIXED_POLICY_DEFAULTS.businessHours).toContain("08:30");
    expect(SLA_FIXED_POLICY_DEFAULTS.workingDays).toMatch(/Monday/i);
    expect(SLA_FIXED_POLICY_DEFAULTS.holidayCalendar).toContain("2026");
  });

  it("declares supported URL filter keys", () => {
    expect(SLA_POLICY_FILTER_KEYS).toEqual(["search", "priority", "status"]);
    expect(DEFAULT_SLA_POLICY_FILTERS).toEqual({
      search: "",
      priority: "",
      status: "",
    });
  });

  it("filters by search, priority and active status", () => {
    expect(
      filterSlaPolicies(POLICIES, {
        ...DEFAULT_SLA_POLICY_FILTERS,
        search: "legacy",
      }).map((policy) => policy.id),
    ).toEqual([3]);
    expect(
      filterSlaPolicies(POLICIES, {
        ...DEFAULT_SLA_POLICY_FILTERS,
        priority: "HIGH",
      }).map((policy) => policy.id),
    ).toEqual([2]);
    expect(
      filterSlaPolicies(POLICIES, {
        ...DEFAULT_SLA_POLICY_FILTERS,
        status: "INACTIVE",
      }).map((policy) => policy.id),
    ).toEqual([3]);
  });

  it("sorts policies by priority, name, durations and status", () => {
    expect(
      sortSlaPolicies(POLICIES, "priority", "ASC").map((policy) => policy.id),
    ).toEqual([1, 2, 3]);
    expect(
      sortSlaPolicies(POLICIES, "priority", "DESC").map((policy) => policy.id),
    ).toEqual([3, 2, 1]);
    expect(
      sortSlaPolicies(POLICIES, "name", "ASC").map((policy) => policy.id),
    ).toEqual([1, 2, 3]);
    expect(
      sortSlaPolicies(POLICIES, "resolutionMinutes", "ASC").map(
        (policy) => policy.id,
      ),
    ).toEqual([1, 2, 3]);
    expect(
      sortSlaPolicies(POLICIES, "status", "ASC").map((policy) => policy.id),
    ).toEqual([3, 1, 2]);
  });

  it("summarizes totals and priority coverage", () => {
    expect(summarizeSlaPolicies(POLICIES)).toEqual({
      total: 3,
      active: 2,
      inactive: 1,
      coveredPriorities: 3,
    });
    expect(summarizeSlaPolicies([])).toEqual({
      total: 0,
      active: 0,
      inactive: 0,
      coveredPriorities: 0,
    });
  });
});

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Issue ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Hardware",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: "2026-12-10T10:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const SLA_TICKETS: TicketResponse[] = [
  ticket(1, {
    priority: "CRITICAL",
    status: "RESOLVED",
    slaStatus: "MET",
    resolvedAt: "2026-12-10T09:00:00.000Z",
    departmentId: 7,
    departmentName: "IT Operations",
  }),
  ticket(2, {
    priority: "CRITICAL",
    status: "IN_PROGRESS",
    slaStatus: "BREACHED",
    slaDueAt: "2026-11-15T10:00:00.000Z",
    departmentId: 7,
    departmentName: "IT Operations",
  }),
  ticket(3, {
    priority: "HIGH",
    status: "CLOSED",
    slaStatus: "BREACHED",
    slaDueAt: "2026-11-20T10:00:00.000Z",
    resolvedAt: "2026-11-21T10:00:00.000Z",
    departmentId: 8,
    departmentName: "Finance",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket(4, {
    priority: "MEDIUM",
    status: "RESOLVED",
    slaStatus: "MET",
    slaDueAt: "2026-12-12T10:00:00.000Z",
    resolvedAt: "2026-12-11T10:00:00.000Z",
    departmentId: 8,
    departmentName: "Finance",
  }),
  ticket(5, {
    priority: "LOW",
    status: "IN_PROGRESS",
    slaStatus: "AT_RISK",
    slaDueAt: null,
    departmentId: null,
    departmentName: null,
    assignedToId: null,
    assignedToName: null,
  }),
  ticket(6, {
    priority: "LOW",
    status: "CANCELLED",
    slaStatus: "N/A",
    slaDueAt: null,
    departmentId: 7,
    departmentName: "IT Operations",
  }),
  ticket(7, {
    priority: "LOW",
    status: "IN_PROGRESS",
    slaStatus: null,
    slaDueAt: null,
  }),
];

describe("SLA performance helpers", () => {
  it("keeps only tracked tickets (excluding N/A and missing SLA status)", () => {
    const filtered = filterSlaPerformanceTickets(
      SLA_TICKETS,
      EMPTY_SLA_PERFORMANCE_FILTERS,
    );
    expect(filtered.map((item) => item.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it("filters performance tickets by search, priority, department and SLA status", () => {
    expect(
      filterSlaPerformanceTickets(SLA_TICKETS, {
        ...EMPTY_SLA_PERFORMANCE_FILTERS,
        search: "alan",
      }).map((item) => item.id),
    ).toEqual([3]);
    expect(
      filterSlaPerformanceTickets(SLA_TICKETS, {
        ...EMPTY_SLA_PERFORMANCE_FILTERS,
        priority: "CRITICAL",
        slaStatus: "BREACHED",
      }).map((item) => item.id),
    ).toEqual([2]);
    expect(
      filterSlaPerformanceTickets(SLA_TICKETS, {
        ...EMPTY_SLA_PERFORMANCE_FILTERS,
        departmentId: "none",
      }).map((item) => item.id),
    ).toEqual([5]);
    expect(
      filterSlaPerformanceTickets(SLA_TICKETS, {
        ...EMPTY_SLA_PERFORMANCE_FILTERS,
        departmentId: "8",
      }).map((item) => item.id),
    ).toEqual([3, 4]);
  });

  it("builds compliance by priority with null rate when nothing is evaluated", () => {
    const rows = buildSlaPriorityCompliance(SLA_TICKETS);
    expect(rows.map((row) => row.priority)).toEqual([
      "LOW",
      "MEDIUM",
      "HIGH",
      "CRITICAL",
    ]);
    const critical = rows.find((row) => row.priority === "CRITICAL");
    expect(critical).toMatchObject({
      met: 1,
      breached: 1,
      evaluated: 2,
      complianceRate: 50,
    });
    const low = rows.find((row) => row.priority === "LOW");
    expect(low).toMatchObject({
      met: 0,
      breached: 0,
      evaluated: 0,
      complianceRate: null,
    });
  });

  it("builds compliance by department and groups missing departments", () => {
    const rows = buildSlaDepartmentCompliance(SLA_TICKETS);
    const operations = rows.find((row) => row.key === "7");
    expect(operations).toMatchObject({
      name: "IT Operations",
      met: 1,
      breached: 1,
      evaluated: 2,
      complianceRate: 50,
    });
    const finance = rows.find((row) => row.key === "8");
    expect(finance).toMatchObject({
      name: "Finance",
      met: 1,
      breached: 1,
      evaluated: 2,
      complianceRate: 50,
    });
    expect(rows.find((row) => row.key === "none")).toMatchObject({
      name: "Unassigned Department",
      evaluated: 0,
      complianceRate: null,
    });
  });

  it("buckets breached tickets over time by month in ascending order", () => {
    expect(buildSlaBreachTrend(SLA_TICKETS)).toEqual([
      { key: "2026-11", label: "Nov 2026", breaches: 2 },
    ]);
    expect(buildSlaBreachTrend([])).toEqual([]);
  });

  it("sorts performance tickets by priority, SLA status, deadline and ticket number", () => {
    const tracked = filterSlaPerformanceTickets(
      SLA_TICKETS,
      EMPTY_SLA_PERFORMANCE_FILTERS,
    );
    expect(
      sortSlaPerformanceTickets(tracked, "priority", "ASC").map(
        (item) => item.id,
      ),
    ).toEqual([1, 2, 3, 4, 5]);
    expect(
      sortSlaPerformanceTickets(tracked, "slaStatus", "ASC").map(
        (item) => item.id,
      ),
    ).toEqual([2, 3, 5, 1, 4]);
    expect(
      sortSlaPerformanceTickets(tracked, "slaDueAt", "ASC").map(
        (item) => item.id,
      ),
    ).toEqual([2, 3, 1, 4, 5]);
    expect(
      sortSlaPerformanceTickets(tracked, "ticketNumber", "DESC").map(
        (item) => item.id,
      ),
    ).toEqual([5, 4, 3, 2, 1]);
  });
});
