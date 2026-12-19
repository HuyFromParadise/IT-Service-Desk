import { describe, expect, it } from "vitest";
import type {
  TicketHistoryResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import {
  AGENT_WORKLOAD_CAPACITY,
  buildAgentAssignmentOptions,
  buildAssignmentHistoryRows,
  canSubmitAssignment,
  countManagerTicketSummary,
  filterAssignmentHistory,
  filterManagerTickets,
  isAssignmentNoteValid,
  sortAssignmentHistory,
  sortManagerTickets,
  type AssignmentHistoryRow,
  type ManagerTicketFilters,
  type TicketHistoryBundle,
} from "./model";

const NOW = new Date("2026-12-19T12:00:00.000Z");

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Subject ${id}`,
    description: `Details ${id}`,
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "OPEN",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 2,
    departmentName: "Network",
    resolutionNote: null,
    slaDueAt: "2026-12-20T10:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: `2026-12-0${Math.min(id, 9)}T10:00:00.000Z`,
    updatedAt: `2026-12-1${Math.min(id, 9)}T09:00:00.000Z`,
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, {
    status: "NEW",
    priority: "HIGH",
    assignedToId: null,
    assignedToName: null,
    slaStatus: "BREACHED",
    slaDueAt: "2026-12-18T10:00:00.000Z",
  }),
  ticket(2, {
    ticketNumber: "SD-1002",
    title: "VPN drops frequently",
    description: "Remote access VPN disconnects",
    categoryId: 2,
    categoryName: "Hardware",
    status: "OPEN",
    priority: "MEDIUM",
    createdById: 8,
    createdByName: "Bob Builder",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaStatus: "AT_RISK",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-12T09:00:00.000Z",
  }),
  ticket(3, {
    status: "IN_PROGRESS",
    priority: "LOW",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    slaStatus: "ON_TRACK",
    slaDueAt: "2026-12-21T10:00:00.000Z",
    createdAt: "2026-12-15T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
  }),
  ticket(4, {
    status: "WAITING_FOR_EMPLOYEE",
    priority: "CRITICAL",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaStatus: "AT_RISK",
    slaDueAt: "2026-12-18T12:00:00.000Z",
    createdAt: "2026-12-14T10:00:00.000Z",
    updatedAt: "2026-12-14T09:00:00.000Z",
  }),
  ticket(5, {
    status: "RESOLVED",
    priority: "MEDIUM",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    slaStatus: "BREACHED",
    slaDueAt: "2026-12-16T10:00:00.000Z",
    resolvedAt: "2026-12-15T10:00:00.000Z",
    createdAt: "2026-12-13T10:00:00.000Z",
    updatedAt: "2026-12-15T10:00:00.000Z",
  }),
  ticket(6, {
    status: "CLOSED",
    priority: "HIGH",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaStatus: "BREACHED",
    slaDueAt: "2026-12-16T10:00:00.000Z",
    resolvedAt: "2026-12-15T10:00:00.000Z",
    closedAt: "2026-12-16T10:00:00.000Z",
    createdAt: "2026-12-11T10:00:00.000Z",
    updatedAt: "2026-12-16T10:00:00.000Z",
  }),
  ticket(7, {
    categoryId: 2,
    categoryName: "Hardware",
    status: "CANCELLED",
    priority: "LOW",
    assignedToId: null,
    assignedToName: null,
    slaStatus: null,
    slaDueAt: null,
    createdAt: "2026-12-09T10:00:00.000Z",
    updatedAt: "2026-12-17T09:00:00.000Z",
  }),
];

describe("countManagerTicketSummary", () => {
  it("counts the eight MGR-02 summary cards", () => {
    expect(countManagerTicketSummary(TICKETS, NOW)).toEqual({
      total: 7,
      newTickets: 1,
      unassigned: 1,
      inProgress: 1,
      waitingForEmployee: 1,
      resolved: 1,
      closed: 1,
      overdue: 2,
    });
  });
});

describe("filterManagerTickets", () => {
  it("combines every MGR-02 filter", () => {
    const filters: ManagerTicketFilters = {
      ticketNumber: "1002",
      keyword: "vpn",
      status: "OPEN",
      priority: "MEDIUM",
      categoryId: "2",
      assignedToId: "11",
      createdById: "8",
      slaStatus: "AT_RISK",
      createdFrom: "2026-12-10",
      createdTo: "2026-12-10",
    };

    expect(filterManagerTickets(TICKETS, filters).map((row) => row.id)).toEqual([
      2,
    ]);

    expect(
      filterManagerTickets(TICKETS, { priority: "HIGH" }).map((row) => row.id),
    ).toEqual([1, 6]);
  });

  it("matches keyword across subject, description, number and creator", () => {
    expect(
      filterManagerTickets(TICKETS, { keyword: "Disconnects" }).map(
        (row) => row.id,
      ),
    ).toEqual([2]);
    expect(
      filterManagerTickets(TICKETS, { keyword: "bob builder" }).map(
        (row) => row.id,
      ),
    ).toEqual([2]);
    expect(
      filterManagerTickets(TICKETS, { keyword: "sd-1003" }).map(
        (row) => row.id,
      ),
    ).toEqual([3]);
  });

  it("filters by assigned agent, unassigned tickets and creator", () => {
    expect(
      filterManagerTickets(TICKETS, { assignedToId: "12" }).map(
        (row) => row.id,
      ),
    ).toEqual([3, 5]);
    expect(
      filterManagerTickets(TICKETS, { assignedToId: "unassigned" }).map(
        (row) => row.id,
      ),
    ).toEqual([1, 7]);
    expect(
      filterManagerTickets(TICKETS, { createdById: "7" }).map(
        (row) => row.id,
      ),
    ).toEqual([1, 3, 4, 5, 6, 7]);
  });

  it("filters by SLA status and inclusive date range", () => {
    expect(
      filterManagerTickets(TICKETS, { slaStatus: "AT_RISK" }).map(
        (row) => row.id,
      ),
    ).toEqual([2, 4]);
    expect(
      filterManagerTickets(TICKETS, {
        createdFrom: "2026-12-11",
        createdTo: "2026-12-14",
      }).map((row) => row.id),
    ).toEqual([4, 5, 6]);
  });
});

describe("sortManagerTickets", () => {
  it("sorts by priority using critical-first ordering", () => {
    expect(
      sortManagerTickets(TICKETS, "priority", "ASC").map((row) => row.id),
    ).toEqual([4, 1, 6, 2, 5, 3, 7]);
    expect(
      sortManagerTickets(TICKETS, "priority", "DESC").map((row) => row.id),
    ).toEqual([3, 7, 2, 5, 1, 6, 4]);
  });

  it("sorts by created/updated timestamps and ticket number", () => {
    expect(
      sortManagerTickets(TICKETS, "createdAt", "DESC").map((row) => row.id),
    ).toEqual([3, 4, 5, 6, 2, 7, 1]);
    expect(
      sortManagerTickets(TICKETS, "updatedAt", "ASC").map((row) => row.id),
    ).toEqual([1, 2, 4, 5, 6, 7, 3]);
    expect(
      sortManagerTickets(TICKETS, "ticketNumber", "ASC").map((row) => row.id),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps undated tickets last when sorting by SLA deadline", () => {
    expect(
      sortManagerTickets(TICKETS, "slaDueAt", "ASC").map((row) => row.id),
    ).toEqual([5, 6, 1, 4, 2, 3, 7]);
    expect(
      sortManagerTickets(TICKETS, "slaDueAt", "DESC").map((row) => row.id),
    ).toEqual([3, 2, 4, 1, 5, 6, 7]);
  });
});

function agent(
  id: number,
  overrides: Partial<UserDetailResponse> = {},
): UserDetailResponse {
  return {
    id,
    fullName: `Agent ${id}`,
    email: `agent${id}@company.com`,
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Network Administration",
    roles: ["ROLE_AGENT"],
    ...overrides,
  };
}

describe("agent assignment model", () => {
  const AGENTS: UserDetailResponse[] = [
    agent(11, { fullName: "Grace Hopper" }),
    agent(12, { fullName: "Alan Turing" }),
    agent(13, { fullName: "Rita Inactive", status: "INACTIVE" }),
  ];

  const WORKLOAD_TICKETS: TicketResponse[] = [
    ...Array.from({ length: AGENT_WORKLOAD_CAPACITY }, (_, index) =>
      ticket(100 + index, {
        status: "OPEN",
        assignedToId: 12,
        assignedToName: "Alan Turing",
        categoryName: index % 2 === 0 ? "Network" : "Hardware",
      }),
    ),
    ticket(120, {
      status: "OPEN",
      assignedToId: 11,
      assignedToName: "Grace Hopper",
      categoryName: "Software",
    }),
    ticket(121, {
      status: "RESOLVED",
      assignedToId: 11,
      assignedToName: "Grace Hopper",
      categoryName: "Network",
    }),
    ticket(122, {
      status: "CLOSED",
      assignedToId: 11,
      assignedToName: "Grace Hopper",
      categoryName: "Hardware",
    }),
  ];

  it("derives employee code, supported categories, active count and workload", () => {
    const options = buildAgentAssignmentOptions(AGENTS, WORKLOAD_TICKETS, null);
    const grace = options.find((option) => option.id === 11);
    const alan = options.find((option) => option.id === 12);
    const rita = options.find((option) => option.id === 13);

    expect(grace).toMatchObject({
      employeeCode: "AG-0011",
      supportedCategories: ["Hardware", "Network", "Software"],
      activeTickets: 1,
      workloadPercent: 20,
      highWorkload: false,
      active: true,
      selectable: true,
    });
    expect(alan).toMatchObject({
      employeeCode: "AG-0012",
      supportedCategories: ["Hardware", "Network"],
      activeTickets: AGENT_WORKLOAD_CAPACITY,
      workloadPercent: 100,
      highWorkload: true,
      active: true,
      selectable: true,
    });
    expect(rita).toMatchObject({
      employeeCode: "AG-0013",
      active: false,
      selectable: false,
      workloadPercent: 0,
    });
  });

  it("keeps active agents before inactive agents and marks the current agent non-selectable", () => {
    const options = buildAgentAssignmentOptions(AGENTS, WORKLOAD_TICKETS, 11);
    expect(options.map((option) => option.id)).toEqual([12, 11, 13]);
    expect(options.find((option) => option.id === 11)).toMatchObject({
      currentAgent: true,
      selectable: false,
    });
  });

  it("requires an active non-current agent and a non-blank assignment note", () => {
    const options = buildAgentAssignmentOptions(AGENTS, WORKLOAD_TICKETS, 11);
    const currentTicket = ticket(1, {
      assignedToId: 11,
      assignedToName: "Grace Hopper",
    });
    const alan = options.find((option) => option.id === 12);
    const grace = options.find((option) => option.id === 11);
    const rita = options.find((option) => option.id === 13);

    expect(isAssignmentNoteValid("   ")).toBe(false);
    expect(isAssignmentNoteValid("  Needs network expertise  ")).toBe(true);
    expect(canSubmitAssignment(currentTicket, grace, "Reassign")).toBe(false);
    expect(canSubmitAssignment(currentTicket, rita, "Reassign")).toBe(false);
    expect(canSubmitAssignment(currentTicket, alan, "   ")).toBe(false);
    expect(canSubmitAssignment(currentTicket, alan, "Reassign")).toBe(true);
  });
});

function history(
  id: number,
  ticketId: number,
  overrides: Partial<TicketHistoryResponse> = {},
): TicketHistoryResponse {
  return {
    id,
    ticketId,
    changedById: 9,
    changedByName: "Morgan Manager",
    actionType: "ASSIGNED",
    fieldName: "assignedTo",
    oldValue: "Unassigned",
    newValue: "Grace Hopper",
    note: "Initial assignment",
    createdAt: `2026-12-1${id}T10:00:00.000Z`,
    ...overrides,
  };
}

const HISTORY_BUNDLES: TicketHistoryBundle[] = [
  {
    ticket: ticket(1, { ticketNumber: "SD-1001" }),
    history: [
      history(1, 1, {
        oldValue: null,
        newValue: "Grace Hopper",
        note: "Initial assignment",
        createdAt: "2026-12-11T10:00:00.000Z",
      }),
      history(2, 1, {
        actionType: "PRIORITY_CHANGED",
        fieldName: "priority",
        oldValue: "MEDIUM",
        newValue: "HIGH",
        note: "Severity changed",
        createdAt: "2026-12-12T10:00:00.000Z",
      }),
      history(3, 1, {
        actionType: "REASSIGNED",
        oldValue: "Grace Hopper",
        newValue: "Alan Turing",
        note: "Load balancing",
        changedById: 10,
        changedByName: "Jordan Lead",
        createdAt: "2026-12-13T10:00:00.000Z",
      }),
    ],
  },
  {
    ticket: ticket(2, { ticketNumber: "SD-1002" }),
    history: [
      history(4, 2, {
        actionType: "CREATED",
        fieldName: null,
        oldValue: null,
        newValue: null,
        note: null,
        createdAt: "2026-12-14T10:00:00.000Z",
      }),
      history(5, 2, {
        oldValue: "Unassigned",
        newValue: "Rita Inactive",
        note: "Replacement coverage",
        changedById: 9,
        changedByName: "Morgan Manager",
        createdAt: "2026-12-15T23:30:00.000Z",
      }),
    ],
  },
];

describe("assignment history model", () => {
  it("keeps only assignment actions and maps columns for each ticket", () => {
    const rows = buildAssignmentHistoryRows(HISTORY_BUNDLES);

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.id)).toEqual([1, 3, 5]);
    expect(rows[0]).toMatchObject({
      ticketId: 1,
      ticketNumber: "SD-1001",
      previousAgent: "Unassigned",
      newAgent: "Grace Hopper",
      assignedBy: "Morgan Manager",
      assignedById: 9,
      note: "Initial assignment",
      actionType: "ASSIGNED",
    });
    expect(rows[1]).toMatchObject({
      previousAgent: "Grace Hopper",
      newAgent: "Alan Turing",
      assignedBy: "Jordan Lead",
      note: "Load balancing",
      actionType: "REASSIGNED",
    });
  });

  it("filters by ticket number, agent, assigner and inclusive local date range", () => {
    const rows = buildAssignmentHistoryRows(HISTORY_BUNDLES);

    expect(
      filterAssignmentHistory(rows, { ticketNumber: "1002" }).map(
        (row) => row.id,
      ),
    ).toEqual([5]);
    expect(
      filterAssignmentHistory(rows, { agent: "Grace Hopper" }).map(
        (row) => row.id,
      ),
    ).toEqual([1, 3]);
    expect(
      filterAssignmentHistory(rows, { assignedById: "10" }).map(
        (row) => row.id,
      ),
    ).toEqual([3]);
    expect(
      filterAssignmentHistory(rows, {
        dateFrom: "2026-12-13",
        dateTo: "2026-12-13",
      }).map((row) => row.id),
    ).toEqual([3]);
    expect(
      filterAssignmentHistory(rows, { dateFrom: "2026-12-15" }).map(
        (row) => row.id,
      ),
    ).toEqual([5]);
  });

  it("sorts by assignment date and ticket number in both directions", () => {
    const rows: AssignmentHistoryRow[] = buildAssignmentHistoryRows(
      HISTORY_BUNDLES,
    );
    expect(
      sortAssignmentHistory(rows, "assignedAt", "DESC").map((row) => row.id),
    ).toEqual([5, 3, 1]);
    expect(
      sortAssignmentHistory(rows, "assignedAt", "ASC").map((row) => row.id),
    ).toEqual([1, 3, 5]);
    expect(
      sortAssignmentHistory(rows, "ticketNumber", "DESC").map((row) => row.id),
    ).toEqual([5, 1, 3]);
  });
});
