import { describe, expect, it } from "vitest";
import type {
  AgentPerformanceDto,
  SlaComplianceDto,
  StatusCountDto,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import {
  buildReport,
  buildReportCategoryOptions,
  buildReportCsv,
  EMPTY_REPORT_FILTERS,
  filterReportTickets,
  hasActiveReportFilters,
  isResolutionBreached,
  type ReportFilters,
} from "./model";

const NOW = new Date("2026-12-18T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;

function iso(offsetMs: number): string {
  return new Date(NOW.getTime() + offsetMs).toISOString();
}

function ticket(
  overrides: Partial<TicketResponse> & Pick<TicketResponse, "id">,
): TicketResponse {
  return {
    ticketNumber: `TKT-${overrides.id}`,
    title: `Ticket ${overrides.id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: iso(10 * HOUR),
    slaStatus: "ON_TRACK",
    createdAt: iso(-24 * HOUR),
    updatedAt: iso(-24 * HOUR),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const ROSTER: UserDetailResponse[] = [
  {
    id: 11,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
  {
    id: 12,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
  {
    id: 13,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "INACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
];

const TICKETS: TicketResponse[] = [
  ticket({
    id: 1,
    priority: "CRITICAL",
    status: "NEW",
    categoryId: 1,
    categoryName: "Network",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: iso(-2 * HOUR),
  }),
  ticket({
    id: 2,
    priority: "HIGH",
    status: "IN_PROGRESS",
    categoryId: 2,
    categoryName: "Hardware",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: iso(-20 * HOUR),
  }),
  ticket({
    id: 3,
    priority: "HIGH",
    status: "RESOLVED",
    categoryId: 1,
    categoryName: "Network",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: iso(-30 * HOUR),
    resolvedAt: iso(-20 * HOUR),
    slaDueAt: iso(-10 * HOUR),
    slaStatus: "MET",
  }),
  ticket({
    id: 4,
    priority: "LOW",
    status: "CLOSED",
    categoryId: 2,
    categoryName: "Hardware",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: iso(-50 * HOUR),
    resolvedAt: iso(-40 * HOUR),
    slaDueAt: iso(-45 * HOUR),
    slaStatus: "ON_TRACK",
  }),
  ticket({
    id: 5,
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    categoryId: 1,
    categoryName: "Network",
    assignedToId: 99,
    assignedToName: "Other Dept Agent",
    createdAt: iso(-5 * 24 * HOUR),
    slaDueAt: iso(-HOUR),
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 6,
    priority: "LOW",
    status: "WAITING_FOR_EMPLOYEE",
    categoryId: null,
    categoryName: null,
    assignedToId: null,
    assignedToName: null,
    createdAt: iso(-6 * 24 * HOUR),
  }),
];

const STATUS_COUNTS: StatusCountDto[] = [
  { status: "NEW", count: 4 },
  { status: "IN_PROGRESS", count: 5 },
];

const AGENT_PERFORMANCE: AgentPerformanceDto[] = [
  {
    agentId: 11,
    agentName: "Grace Hopper",
    agentEmail: "grace@company.com",
    activeTickets: 7,
    resolvedTickets: 8,
    overdueTickets: 2,
  },
];

const COMPLIANCE: SlaComplianceDto = {
  totalTrackedTickets: 9,
  responseMetCount: 5,
  responseBreachedCount: 4,
  responseComplianceRate: 55.56,
  resolutionMetCount: 6,
  resolutionBreachedCount: 3,
  resolutionComplianceRate: 66.67,
};

const BASE_FILTERS: ReportFilters = { ...EMPTY_REPORT_FILTERS };

describe("filterReportTickets", () => {
  it("applies date range, agent, category and priority filters together", () => {
    expect(
      filterReportTickets(TICKETS, {
        ...BASE_FILTERS,
        from: "2026-12-17",
        to: "2026-12-18",
      }).map((item) => item.id),
    ).toEqual([1, 2, 3]);

    expect(
      filterReportTickets(TICKETS, { ...BASE_FILTERS, agentId: "12" }).map(
        (item) => item.id,
      ),
    ).toEqual([2, 4]);

    expect(
      filterReportTickets(TICKETS, {
        ...BASE_FILTERS,
        agentId: "unassigned",
      }).map((item) => item.id),
    ).toEqual([6]);

    expect(
      filterReportTickets(TICKETS, { ...BASE_FILTERS, categoryId: "1" }).map(
        (item) => item.id,
      ),
    ).toEqual([1, 3, 5]);

    expect(
      filterReportTickets(
        TICKETS,
        {
          ...BASE_FILTERS,
          categoryId: "2",
          priority: "LOW",
        },
      ).map((item) => item.id),
    ).toEqual([4]);
  });

  it("detects active filters for snapshot fallback", () => {
    expect(hasActiveReportFilters(BASE_FILTERS)).toBe(false);
    expect(
      hasActiveReportFilters({ ...BASE_FILTERS, priority: "HIGH" }),
    ).toBe(true);
  });

  it("derives sorted category options from tickets", () => {
    expect(buildReportCategoryOptions(TICKETS)).toEqual([
      { value: "1", label: "Network" },
      { value: "2", label: "Hardware" },
    ]);
  });
});

function build(
  type: Parameters<typeof buildReport>[0]["type"],
  overrides: Partial<Parameters<typeof buildReport>[0]> = {},
) {
  return buildReport({
    type,
    tickets: filterReportTickets(TICKETS, BASE_FILTERS),
    roster: ROSTER,
    range: { from: "", to: "" },
    filters: BASE_FILTERS,
    now: NOW,
    ...overrides,
  });
}

describe("buildReport", () => {
  it("builds the ticket volume report with KPIs, series and table", () => {
    const view = build("volume");
    expect(view.title).toBe("Ticket Volume Report");
    expect(view.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["total", "6"],
      ["active", "4"],
      ["resolved", "2"],
      ["unassigned", "1"],
    ]);
    expect(view.chart.kind).toBe("line");
    expect(view.table.rows).toHaveLength(5);
    expect(view.table.rows[0]).toMatchObject({ count: 1 });
  });

  it("builds the priority report and calculates shares", () => {
    const view = build("priority");
    expect(view.chart.kind).toBe("pie");
    expect(view.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["total", "6"],
      ["critical", "1"],
      ["high", "2"],
      ["unassigned", "1"],
    ]);
    expect(view.table.rows).toEqual([
      { priority: "CRITICAL", label: "Critical", count: 1, share: 17, open: 1, resolved: 0 },
      { priority: "HIGH", label: "High", count: 2, share: 33, open: 1, resolved: 1 },
      { priority: "MEDIUM", label: "Medium", count: 1, share: 17, open: 1, resolved: 0 },
      { priority: "LOW", label: "Low", count: 2, share: 33, open: 1, resolved: 1 },
    ]);
  });

  it("builds the resolution report from resolved tickets per roster agent", () => {
    const view = build("resolution");
    expect(view.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["resolved", "2"],
      ["avgResolution", "10h"],
      ["withinSla", "1"],
      ["breached", "1"],
    ]);
    expect(view.table.rows).toEqual([
      {
        agentId: 12,
        agentName: "Alan Turing",
        resolved: 1,
        avgResolution: "10h",
        breached: 1,
      },
      {
        agentId: 11,
        agentName: "Grace Hopper",
        resolved: 1,
        avgResolution: "10h",
        breached: 0,
      },
    ]);
    expect(view.chart.ariaLabel).toBe(
      "Bar chart of average resolution time by agent",
    );
  });

  it("builds agent performance for roster agents only, keeping zero rows", () => {
    const view = build("agent-performance");
    expect(view.table.rows.map((row) => row.agentName)).toEqual([
      "Ada Lovelace",
      "Alan Turing",
      "Grace Hopper",
    ]);
    expect(view.table.rows.find((row) => row.agentName === "Other Dept Agent"))
      .toBeUndefined();
    expect(view.table.rows.find((row) => row.agentName === "Ada Lovelace"))
      .toMatchObject({ active: 0, resolved: 0, overdue: 0 });
  });

  it("uses report endpoint snapshots for the unfiltered agent view", () => {
    const view = build("agent-performance", {
      snapshot: { agentPerformance: AGENT_PERFORMANCE },
    });
    const grace = view.table.rows.find((row) => row.agentId === 11);
    expect(grace).toMatchObject({
      active: 7,
      resolved: 8,
      overdue: 2,
    });
  });

  it("uses SLA compliance snapshot only when no filters are active", () => {
    const unfiltered = build("sla-compliance", {
      snapshot: { slaCompliance: COMPLIANCE },
    });
    expect(unfiltered.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["responseRate", "55.56%"],
      ["resolutionRate", "66.67%"],
      ["responseBreaches", "4"],
      ["resolutionBreaches", "3"],
    ]);
    expect(unfiltered.chart.data.map((row) => row.label)).toEqual([
      "Response",
      "Resolution",
    ]);

    const filtered = build("sla-compliance", {
      filters: { ...BASE_FILTERS, priority: "HIGH" },
      tickets: filterReportTickets(TICKETS, {
        ...BASE_FILTERS,
        priority: "HIGH",
      }),
      snapshot: { slaCompliance: COMPLIANCE, statusCounts: STATUS_COUNTS },
    });
    expect(filtered.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["responseRate", "—"],
      ["resolutionRate", "100%"],
      ["responseBreaches", "—"],
      ["resolutionBreaches", "0"],
    ]);
    expect(filtered.chart.data.map((row) => row.label)).toEqual([
      "Resolution",
    ]);
  });

  it("excludes open not-yet-due tickets from filtered SLA compliance", () => {
    const filters: ReportFilters = { ...BASE_FILTERS, categoryId: "2" };
    const view = build("sla-compliance", {
      filters,
      tickets: filterReportTickets(TICKETS, filters),
      snapshot: { slaCompliance: COMPLIANCE },
    });
    expect(view.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["responseRate", "—"],
      ["resolutionRate", "0%"],
      ["responseBreaches", "—"],
      ["resolutionBreaches", "1"],
    ]);
    expect(view.table.rows).toEqual([
      { metric: "Response SLA", met: "—", breached: "—", rate: "—" },
      { metric: "Resolution SLA", met: "0", breached: "1", rate: "0%" },
    ]);
    expect(view.chart.data).toEqual([
      { label: "Resolution", met: 0, breached: 1 },
    ]);
  });

  it("rounds filtered SLA rates to two decimals and blanks a zero denominator", () => {
    const filtered = build("sla-compliance", {
      filters: { ...BASE_FILTERS, priority: "HIGH" },
      tickets: [
        ticket({
          id: 101,
          priority: "HIGH",
          status: "RESOLVED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-3 * HOUR),
          slaStatus: "MET",
        }),
        ticket({
          id: 102,
          priority: "HIGH",
          status: "CLOSED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-3 * HOUR),
          slaStatus: "MET",
        }),
        ticket({
          id: 103,
          priority: "HIGH",
          status: "RESOLVED",
          slaDueAt: iso(-4 * HOUR),
          resolvedAt: iso(-3 * HOUR),
          slaStatus: "BREACHED",
        }),
        ticket({
          id: 104,
          priority: "HIGH",
          status: "IN_PROGRESS",
          slaDueAt: iso(10 * HOUR),
          slaStatus: "ON_TRACK",
        }),
      ],
    });
    expect(filtered.kpis.find((kpi) => kpi.key === "resolutionRate")?.value)
      .toBe("66.67%");

    const empty = build("sla-compliance", {
      filters: { ...BASE_FILTERS, priority: "HIGH" },
      tickets: [
        ticket({
          id: 105,
          priority: "HIGH",
          status: "IN_PROGRESS",
          slaDueAt: iso(10 * HOUR),
          slaStatus: "ON_TRACK",
        }),
      ],
    });
    expect(empty.kpis.find((kpi) => kpi.key === "resolutionRate")?.value)
      .toBe("—");
    expect(empty.table.rows[1]).toEqual({
      metric: "Resolution SLA",
      met: "0",
      breached: "0",
      rate: "—",
    });
  });

  it("scopes resolution KPIs to the roster agent rows in the table", () => {
    const view = build("resolution", {
      tickets: [
        ...TICKETS,
        ticket({
          id: 50,
          status: "RESOLVED",
          assignedToId: 99,
          assignedToName: "Other Dept Agent",
          createdAt: iso(-10 * HOUR),
          resolvedAt: iso(-5 * HOUR),
          slaDueAt: iso(-7 * HOUR),
          slaStatus: "MET",
        }),
      ],
    });
    expect(view.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["resolved", "2"],
      ["avgResolution", "10h"],
      ["withinSla", "1"],
      ["breached", "1"],
    ]);
    expect(view.table.rows).toHaveLength(2);
  });

  it("returns no agent rows when the roster is empty", () => {
    const view = build("agent-performance", { roster: [] });
    expect(view.table.rows).toEqual([]);
    expect(view.kpis.map((kpi) => [kpi.key, kpi.value])).toEqual([
      ["active", "0"],
      ["resolved", "0"],
      ["overdue", "0"],
      ["agents", "0"],
    ]);
  });

  it("ignores stale slaStatus when deriving resolution breaches", () => {
    expect(
      isResolutionBreached(
        ticket({
          id: 201,
          status: "CLOSED",
          slaDueAt: iso(10 * HOUR),
          resolvedAt: null,
          slaStatus: "BREACHED",
        }),
        NOW,
      ),
    ).toBe(false);
    expect(
      isResolutionBreached(
        ticket({
          id: 202,
          status: "RESOLVED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-HOUR),
          slaStatus: "MET",
        }),
        NOW,
      ),
    ).toBe(true);
    expect(
      isResolutionBreached(
        ticket({
          id: 203,
          status: "IN_PROGRESS",
          slaDueAt: iso(10 * HOUR),
          slaStatus: "BREACHED",
        }),
        NOW,
      ),
    ).toBe(false);
    expect(
      isResolutionBreached(
        ticket({
          id: 204,
          status: "IN_PROGRESS",
          slaDueAt: iso(-HOUR),
          slaStatus: "ON_TRACK",
        }),
        NOW,
      ),
    ).toBe(true);
    expect(
      isResolutionBreached(
        ticket({
          id: 205,
          status: "RESOLVED",
          slaDueAt: iso(-HOUR),
          resolvedAt: null,
          slaStatus: "MET",
        }),
        NOW,
      ),
    ).toBe(true);
  });

  it("exposes an empty table when no tickets match", () => {
    const view = build("volume", {
      tickets: [],
      range: { from: "2030-01-01", to: "2030-01-02" },
    });
    expect(view.table.rows).toEqual([
      { label: expect.any(String), count: 0 },
      { label: expect.any(String), count: 0 },
    ]);
    expect(view.kpis[0].value).toBe("0");
  });
});

describe("buildReportCsv", () => {
  it("includes the report title, active filters and table rows", () => {
    const filters: ReportFilters = {
      ...BASE_FILTERS,
      priority: "HIGH",
      agentId: "12",
      from: "2026-12-17",
    };
    const view = build("priority", {
      filters,
      tickets: filterReportTickets(TICKETS, filters),
    });
    const csv = buildReportCsv(view, filters, {
      agent: "Alan Turing",
      category: "All categories",
    });
    expect(csv).toContain("Report,Ticket Priority Report");
    expect(csv).toContain("Date From,2026-12-17");
    expect(csv).toContain("Agent,Alan Turing");
    expect(csv).toContain("Priority,High");
    expect(csv).toContain("Agent,Alan Turing");
    expect(csv).toContain("HIGH,High,1,100,1,0");
  });

  it("protects exported cells from formula injection", () => {
    const maliciousRoster: UserDetailResponse[] = [
      {
        ...ROSTER[0],
        fullName: "=HYPERLINK(\"http://evil\")",
      },
    ];
    const view = build("agent-performance", { roster: maliciousRoster });
    const csv = buildReportCsv(view, BASE_FILTERS);
    expect(csv).not.toContain(",=HYPERLINK");
    expect(csv).toContain("'=HYPERLINK");
  });
});
