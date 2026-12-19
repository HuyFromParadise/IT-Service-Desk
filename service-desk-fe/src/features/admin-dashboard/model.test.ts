import { describe, expect, it } from "vitest";
import type {
  AdminDashboardResponse,
  AuditLogResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import {
  ADMIN_ALERT_REASON_LABELS,
  buildAdminActivityRows,
  buildAdminAlerts,
  buildAdminDashboardCsv,
  buildAdminDepartmentRows,
  buildAdminPriorityRows,
  buildAdminStatusRows,
  buildAdminVolumeSeries,
  hasActiveAdminRange,
  summarizeAdminDashboard,
} from "./model";

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-18T12:00:00.000Z");

function makeTicket(
  overrides: Partial<TicketResponse> &
    Pick<TicketResponse, "id" | "ticketNumber" | "title">,
): TicketResponse {
  return {
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: new Date(NOW.getTime() + 24 * HOUR).toISOString(),
    slaStatus: null,
    createdAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
    updatedAt: new Date(NOW.getTime() - 2 * HOUR).toISOString(),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const DASHBOARD: AdminDashboardResponse = {
  totalUsers: 20,
  totalDepartments: 3,
  totalTickets: 4,
  ticketsByPriority: [
    { priority: "LOW", count: 1 },
    { priority: "MEDIUM", count: 1 },
    { priority: "HIGH", count: 1 },
    { priority: "CRITICAL", count: 1 },
  ],
  slaCompliance: {
    totalTrackedTickets: 4,
    responseMetCount: 1,
    responseBreachedCount: 1,
    responseComplianceRate: 50,
    resolutionMetCount: 1,
    resolutionBreachedCount: 1,
    resolutionComplianceRate: 50,
  },
};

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
    roles: ["ROLE_EMPLOYEE"],
  },
  {
    id: 3,
    fullName: "Former User",
    email: "former@company.com",
    status: "INACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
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

const TICKETS: TicketResponse[] = [
  // Active overdue critical unassigned ticket
  makeTicket({
    id: 1,
    ticketNumber: "TKT-1",
    title: "Server room overheating",
    priority: "CRITICAL",
    status: "OPEN",
    assignedToId: null,
    assignedToName: null,
    departmentId: 7,
    departmentName: "IT Operations",
    createdAt: "2026-12-18T06:00:00.000Z",
    slaDueAt: "2026-12-18T10:00:00.000Z",
  }),
  // Active on-track
  makeTicket({
    id: 2,
    ticketNumber: "TKT-2",
    title: "VPN disconnects",
    priority: "HIGH",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 7,
    departmentName: "IT Operations",
    createdAt: "2026-12-17T09:00:00.000Z",
    slaDueAt: "2026-12-19T09:00:00.000Z",
  }),
  // Resolved within SLA
  makeTicket({
    id: 3,
    ticketNumber: "TKT-3",
    title: "Printer jam",
    priority: "LOW",
    status: "RESOLVED",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    departmentId: 8,
    departmentName: "Finance",
    createdAt: "2026-12-10T10:00:00.000Z",
    resolvedAt: "2026-12-10T14:00:00.000Z",
    slaDueAt: "2026-12-11T10:00:00.000Z",
  }),
  // Resolved late (breached)
  makeTicket({
    id: 4,
    ticketNumber: "TKT-4",
    title: "Payroll access",
    priority: "MEDIUM",
    status: "CLOSED",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    departmentId: 8,
    departmentName: "Finance",
    createdAt: "2026-12-05T10:00:00.000Z",
    resolvedAt: "2026-12-06T15:00:00.000Z",
    slaDueAt: "2026-12-06T10:00:00.000Z",
  }),
];

describe("admin dashboard range helpers", () => {
  it("detects active date ranges", () => {
    expect(hasActiveAdminRange({ from: "", to: "" })).toBe(false);
    expect(hasActiveAdminRange({ from: "2026-12-01", to: "" })).toBe(true);
    expect(hasActiveAdminRange({ from: "", to: "2026-12-31" })).toBe(true);
  });
});

describe("summarizeAdminDashboard", () => {
  it("builds the eight summary cards from the API snapshot and system lists", () => {
    const summary = summarizeAdminDashboard({
      dashboard: DASHBOARD,
      tickets: TICKETS,
      users: USERS,
      now: NOW,
    });

    expect(summary).toEqual({
      totalUsers: 20,
      activeUsers: 2,
      totalDepartments: 3,
      totalTickets: 4,
      openTickets: 2,
      resolvedTickets: 2,
      overdueTickets: 1,
      slaComplianceRate: 50,
    });
  });

  it("recomputes ticket cards and resolution SLA from ranged tickets", () => {
    const summary = summarizeAdminDashboard({
      dashboard: DASHBOARD,
      tickets: TICKETS,
      users: USERS,
      range: { from: "2026-12-05", to: "2026-12-11" },
      now: NOW,
    });

    expect(summary.totalUsers).toBe(20);
    expect(summary.activeUsers).toBe(2);
    expect(summary.totalDepartments).toBe(3);
    expect(summary.totalTickets).toBe(2);
    expect(summary.openTickets).toBe(0);
    expect(summary.resolvedTickets).toBe(2);
    expect(summary.overdueTickets).toBe(0);
    // One resolved within SLA, one resolved late => 50%.
    expect(summary.slaComplianceRate).toBe(50);
  });

  it("matches backend resolution compliance semantics for filtered ranges", () => {
    // Only TKT-1 (open, overdue) and TKT-2 (open, not due) are in range:
    // TKT-1 counts as a resolution breach; TKT-2 is excluded from denominator.
    const summary = summarizeAdminDashboard({
      dashboard: DASHBOARD,
      tickets: TICKETS,
      users: USERS,
      range: { from: "2026-12-17", to: "2026-12-18" },
      now: NOW,
    });

    expect(summary.totalTickets).toBe(2);
    expect(summary.openTickets).toBe(2);
    expect(summary.resolvedTickets).toBe(0);
    expect(summary.overdueTickets).toBe(1);
    expect(summary.slaComplianceRate).toBe(0);
  });

  it("shows no SLA rate when no ranged ticket has been evaluated", () => {
    const summary = summarizeAdminDashboard({
      dashboard: DASHBOARD,
      tickets: TICKETS,
      users: USERS,
      range: { from: "2026-12-17", to: "2026-12-17" },
      now: NOW,
    });

    // Only TKT-2 on Dec 17: in progress, not due -> nothing evaluated.
    expect(summary.totalTickets).toBe(1);
    expect(summary.slaComplianceRate).toBeNull();
  });

  it("shows — instead of the backend 100% default when nothing is evaluated all-time", () => {
    const summary = summarizeAdminDashboard({
      dashboard: {
        ...DASHBOARD,
        slaCompliance: {
          ...DASHBOARD.slaCompliance,
          resolutionMetCount: 0,
          resolutionBreachedCount: 0,
          resolutionComplianceRate: 100,
        },
      },
      tickets: [],
      users: USERS,
      now: NOW,
    });

    expect(summary.slaComplianceRate).toBeNull();
  });

  it("counts cancelled overdue tickets as resolution breaches like the SLA query", () => {
    const cancelledOverdue = makeTicket({
      id: 30,
      ticketNumber: "TKT-30",
      title: "Cancelled after deadline",
      status: "CANCELLED",
      slaStatus: "N/A",
      assignedToId: 11,
      assignedToName: "Grace Hopper",
      createdAt: "2026-12-17T08:00:00.000Z",
      slaDueAt: "2026-12-17T12:00:00.000Z",
      resolvedAt: null,
    });

    const summary = summarizeAdminDashboard({
      dashboard: DASHBOARD,
      tickets: [cancelledOverdue],
      users: USERS,
      range: { from: "2026-12-17", to: "2026-12-17" },
      now: NOW,
    });

    expect(summary.totalTickets).toBe(1);
    expect(summary.slaComplianceRate).toBe(0);
  });
});

describe("buildAdminStatusRows", () => {
  it("returns every status in canonical order with counts", () => {
    const rows = buildAdminStatusRows(TICKETS);

    expect(rows.map((row) => row.status)).toEqual([
      "NEW",
      "OPEN",
      "IN_PROGRESS",
      "WAITING_FOR_EMPLOYEE",
      "RESOLVED",
      "CLOSED",
      "REOPENED",
      "CANCELLED",
    ]);
    expect(rows.find((row) => row.status === "OPEN")?.count).toBe(1);
    expect(rows.find((row) => row.status === "IN_PROGRESS")?.count).toBe(1);
    expect(rows.find((row) => row.status === "RESOLVED")?.count).toBe(1);
    expect(rows.find((row) => row.status === "CLOSED")?.count).toBe(1);
    expect(rows.find((row) => row.status === "NEW")?.count).toBe(0);
  });
});

describe("buildAdminPriorityRows", () => {
  it("uses the dashboard priority snapshot when provided", () => {
    const rows = buildAdminPriorityRows(TICKETS, DASHBOARD.ticketsByPriority);

    expect(rows.map((row) => row.priority)).toEqual([
      "LOW",
      "MEDIUM",
      "HIGH",
      "CRITICAL",
    ]);
    expect(rows.map((row) => row.count)).toEqual([1, 1, 1, 1]);
  });

  it("derives priority counts from tickets for ranged views", () => {
    const rows = buildAdminPriorityRows(TICKETS);

    expect(rows.map((row) => row.count)).toEqual([1, 1, 1, 1]);
  });
});

describe("buildAdminDepartmentRows", () => {
  it("groups tickets by department with total, open and resolved counts", () => {
    const tickets = [
      ...TICKETS,
      makeTicket({
        id: 5,
        ticketNumber: "TKT-5",
        title: "Legacy app",
        status: "NEW",
        departmentId: null,
        departmentName: null,
      }),
      makeTicket({
        id: 6,
        ticketNumber: "TKT-6",
        title: "Another finance issue",
        status: "WAITING_FOR_EMPLOYEE",
        departmentId: 8,
        departmentName: "Finance",
      }),
    ];

    const rows = buildAdminDepartmentRows(tickets);

    expect(rows).toEqual([
      {
        key: "8",
        name: "Finance",
        total: 3,
        open: 1,
        resolved: 2,
      },
      {
        key: "7",
        name: "IT Operations",
        total: 2,
        open: 2,
        resolved: 0,
      },
      {
        key: "none",
        name: "Unassigned Department",
        total: 1,
        open: 1,
        resolved: 0,
      },
    ]);
  });
});

describe("buildAdminVolumeSeries", () => {
  const volumeTickets = [
    makeTicket({
      id: 1,
      ticketNumber: "TKT-1",
      title: "Created Dec 1",
      createdAt: "2026-12-01T08:00:00.000Z",
    }),
    makeTicket({
      id: 2,
      ticketNumber: "TKT-2",
      title: "Created Dec 2",
      createdAt: "2026-12-02T08:00:00.000Z",
      status: "RESOLVED",
      resolvedAt: "2026-12-02T15:00:00.000Z",
    }),
    makeTicket({
      id: 3,
      ticketNumber: "TKT-3",
      title: "Created Dec 8",
      createdAt: "2026-12-08T08:00:00.000Z",
      status: "CLOSED",
      resolvedAt: "2026-12-08T15:00:00.000Z",
    }),
  ];

  it("builds daily created and resolved points across the selected range", () => {
    const points = buildAdminVolumeSeries(
      volumeTickets,
      { from: "2026-12-01", to: "2026-12-03" },
      "day",
    );

    expect(points.map((point) => [point.key, point.created, point.resolved])).toEqual([
      ["2026-12-01", 1, 0],
      ["2026-12-02", 1, 1],
      ["2026-12-03", 0, 0],
    ]);
  });

  it("groups created and resolved counts into weekly buckets", () => {
    const points = buildAdminVolumeSeries(
      volumeTickets,
      { from: "2026-12-01", to: "2026-12-13" },
      "week",
    );

    expect(points.map((point) => [point.key, point.created, point.resolved])).toEqual([
      ["2026-11-30", 2, 1],
      ["2026-12-07", 1, 1],
    ]);
  });

  it("groups created and resolved counts into monthly buckets", () => {
    const points = buildAdminVolumeSeries(
      volumeTickets,
      { from: "2026-11-01", to: "2026-12-31" },
      "month",
    );

    expect(points.map((point) => [point.key, point.label, point.created, point.resolved])).toEqual([
      ["2026-11", "Nov 2026", 0, 0],
      ["2026-12", "Dec 2026", 3, 2],
    ]);
  });

  it("uses only active event buckets when no explicit range is selected", () => {
    const points = buildAdminVolumeSeries(
      volumeTickets,
      { from: "", to: "" },
      "day",
    );

    expect(points.map((point) => point.key)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-08",
    ]);
  });

  it("coarsens wide ranges so the chart and table stay bounded", () => {
    const points = buildAdminVolumeSeries(
      volumeTickets,
      { from: "2020-01-01", to: "2026-12-31" },
      "day",
    );

    expect(points).toHaveLength(84);
    expect(points[0].key).toBe("2020-01");
    expect(points[points.length - 1].key).toBe("2026-12");
  });

  it("caps extremely long monthly ranges at the bucket limit", () => {
    const points = buildAdminVolumeSeries(
      [],
      { from: "1900-01-01", to: "2100-12-31" },
      "month",
    );

    expect(points.length).toBeLessThanOrEqual(180);
  });
});

describe("buildAdminAlerts", () => {
  it("dedupes a ticket that matches critical, breached and unassigned at once", () => {
    const alerts = buildAdminAlerts(TICKETS, NOW);

    expect(alerts).toHaveLength(1);
    expect(alerts[0].ticket.id).toBe(1);
    expect(alerts[0].reasons).toEqual([
      "critical",
      "breached",
      "unassigned",
    ]);
    expect(alerts[0].reasons.map((reason) => ADMIN_ALERT_REASON_LABELS[reason])).toEqual([
      "Critical",
      "SLA Breached",
      "Unassigned",
    ]);
  });

  it("includes each actionable ticket once and excludes healthy or terminal tickets", () => {
    const tickets = [
      makeTicket({
        id: 10,
        ticketNumber: "TKT-10",
        title: "Unassigned high",
        priority: "HIGH",
        status: "NEW",
        assignedToId: null,
        assignedToName: null,
        slaDueAt: new Date(NOW.getTime() + 10 * HOUR).toISOString(),
      }),
      makeTicket({
        id: 11,
        ticketNumber: "TKT-11",
        title: "Breached only",
        priority: "LOW",
        status: "IN_PROGRESS",
        slaDueAt: new Date(NOW.getTime() - HOUR).toISOString(),
      }),
      makeTicket({
        id: 12,
        ticketNumber: "TKT-12",
        title: "Resolved late critical",
        priority: "CRITICAL",
        status: "RESOLVED",
        assignedToId: null,
        assignedToName: null,
        slaDueAt: new Date(NOW.getTime() - 5 * HOUR).toISOString(),
        resolvedAt: new Date(NOW.getTime() - HOUR).toISOString(),
      }),
      makeTicket({
        id: 13,
        ticketNumber: "TKT-13",
        title: "Open ticket due later today",
        priority: "LOW",
        status: "OPEN",
        slaDueAt: new Date(NOW.getTime() + HOUR).toISOString(),
      }),
    ];

    const alerts = buildAdminAlerts(tickets, NOW);

    expect(alerts.map((alert) => alert.ticket.id)).toEqual([10, 11]);
    expect(alerts[0].reasons).toEqual(["unassigned"]);
    expect(alerts[1].reasons).toEqual(["breached"]);
  });

  it("ignores overdue tickets explicitly marked N/A for SLA", () => {
    const alerts = buildAdminAlerts(
      [
        makeTicket({
          id: 20,
          ticketNumber: "TKT-20",
          title: "No SLA ticket",
          status: "OPEN",
          assignedToId: 11,
          assignedToName: "Grace Hopper",
          slaStatus: "N/A",
          slaDueAt: new Date(NOW.getTime() - HOUR).toISOString(),
        }),
      ],
      NOW,
    );

    expect(alerts).toEqual([]);
  });
});

describe("buildAdminActivityRows", () => {
  const logs: AuditLogResponse[] = [
    {
      id: 1,
      userId: 2,
      action: "TICKET_CREATED",
      entityType: "Ticket",
      entityId: 4,
      oldValue: null,
      newValue: "TKT-4",
      ipAddress: "127.0.0.1",
      createdAt: "2026-12-18T09:00:00.000Z",
    },
    {
      id: 2,
      userId: 99,
      action: "TICKET_STATUS_IN_PROGRESS",
      entityType: "Ticket",
      entityId: 4,
      oldValue: "OPEN",
      newValue: "IN_PROGRESS",
      ipAddress: "127.0.0.1",
      createdAt: "2026-12-18T10:00:00.000Z",
    },
    {
      id: 3,
      userId: null,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: 2,
      oldValue: null,
      newValue: null,
      ipAddress: "SYSTEM",
      createdAt: "2026-12-18T08:00:00.000Z",
    },
  ];

  it("maps audit entries to user, action, entity, description and time rows", () => {
    const rows = buildAdminActivityRows(logs, USERS);

    expect(rows.map((row) => row.id)).toEqual([2, 1, 3]);
    expect(rows[0]).toEqual({
      id: 2,
      user: "User #99",
      action: "Ticket Status In Progress",
      entity: "Ticket #4",
      description: "OPEN → IN_PROGRESS",
      createdAt: "2026-12-18T10:00:00.000Z",
    });
    expect(rows[1]).toMatchObject({
      user: "Ada Lovelace",
      action: "Ticket Created",
      entity: "Ticket #4",
      description: "TKT-4",
    });
    expect(rows[2]).toMatchObject({
      user: "System",
      action: "User Login",
      entity: "User #2",
      description: "—",
    });
  });
});

describe("buildAdminDashboardCsv", () => {
  const summary = summarizeAdminDashboard({
    dashboard: {
      ...DASHBOARD,
      totalUsers: 2,
      totalDepartments: 2,
      totalTickets: 2,
      slaCompliance: {
        ...DASHBOARD.slaCompliance,
        resolutionComplianceRate: 50,
      },
    },
    tickets: TICKETS.slice(2),
    users: USERS,
    range: { from: "2026-12-05", to: "2026-12-11" },
    now: NOW,
  });

  it("exports the selected range, summary, charts, alerts and activities", () => {
    const csv = buildAdminDashboardCsv({
      range: { from: "2026-12-05", to: "2026-12-11" },
      summary,
      statusRows: buildAdminStatusRows(TICKETS.slice(2)),
      priorityRows: buildAdminPriorityRows(TICKETS.slice(2)),
      departmentRows: buildAdminDepartmentRows(TICKETS.slice(2)),
      alerts: buildAdminAlerts(TICKETS.slice(2), NOW),
      activities: buildAdminActivityRows([], USERS),
    });

    expect(csv).toContain("Report,Admin Dashboard");
    expect(csv).toContain("Date From,2026-12-05");
    expect(csv).toContain("Date To,2026-12-11");
    expect(csv).toContain("Total Tickets,2");
    expect(csv).toContain("SLA Compliance Rate,50%");
    expect(csv).toContain("Finance,2,0,2");
    expect(csv).toContain("Recent Activities");
  });

  it("marks all-time exports and neutralizes spreadsheet formulas", () => {
    const csv = buildAdminDashboardCsv({
      range: { from: "", to: "" },
      summary: summarizeAdminDashboard({
        dashboard: DASHBOARD,
        tickets: TICKETS,
        users: USERS,
        now: NOW,
      }),
      statusRows: buildAdminStatusRows([
        makeTicket({
          id: 9,
          ticketNumber: "TKT-9",
          title: "=cmd|' /C calc'!A0",
          status: "NEW",
          departmentId: 7,
          departmentName: "+Danger",
        }),
      ]),
      priorityRows: buildAdminPriorityRows([]),
      departmentRows: buildAdminDepartmentRows([
        makeTicket({
          id: 9,
          ticketNumber: "TKT-9",
          title: "=cmd|' /C calc'!A0",
          status: "NEW",
          departmentId: 7,
          departmentName: "+Danger",
        }),
      ]),
      alerts: buildAdminAlerts(
        [
          makeTicket({
            id: 9,
            ticketNumber: "TKT-9",
            title: "=cmd|' /C calc'!A0",
            status: "NEW",
            priority: "CRITICAL",
            departmentId: 7,
            departmentName: "+Danger",
          }),
        ],
        NOW,
      ),
      activities: [],
    });

    expect(csv).toContain("Date Range,All time");
    expect(csv).toContain("'+Danger,1,1,0");
    expect(csv).toContain("'=cmd|' /C calc'!A0");
  });
});
