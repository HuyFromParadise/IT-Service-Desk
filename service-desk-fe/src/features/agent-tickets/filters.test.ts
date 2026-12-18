import { describe, expect, it } from "vitest";
import type { TicketResponse } from "@/types/api";
import {
  AGENT_TICKET_FILTER_KEYS,
  countAgentAssignedSummary,
  countQueueTabTickets,
  filterAgentTickets,
  parseQueueTab,
  QUEUE_TABS,
  sortAgentTickets,
} from "./filters";

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Subject ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "OPEN",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const NOW = new Date("2026-12-18T12:00:00.000Z");

describe("countAgentAssignedSummary", () => {
  it("counts cards from the assigned dataset including overdue rules", () => {
    const summary = countAgentAssignedSummary(
      [
        ticket(1, { status: "NEW" }),
        ticket(2, { status: "IN_PROGRESS" }),
        ticket(3, { status: "WAITING_FOR_EMPLOYEE" }),
        ticket(4, { status: "RESOLVED" }),
        ticket(5, { status: "CLOSED" }),
        ticket(6, { slaStatus: "BREACHED" }),
        ticket(7, { slaDueAt: "2026-12-18T10:00:00.000Z" }),
        ticket(8, { slaDueAt: "2026-12-19T10:00:00.000Z", slaStatus: "ON_TRACK" }),
        ticket(9, { status: "RESOLVED", slaStatus: "BREACHED" }),
      ],
      NOW,
    );

    expect(summary).toEqual({
      total: 9,
      NEW: 1,
      IN_PROGRESS: 1,
      WAITING_FOR_EMPLOYEE: 1,
      RESOLVED: 2,
      OVERDUE: 2,
    });
  });

  it("returns zeros for an empty dataset", () => {
    expect(countAgentAssignedSummary([], NOW)).toEqual({
      total: 0,
      NEW: 0,
      IN_PROGRESS: 0,
      WAITING_FOR_EMPLOYEE: 0,
      RESOLVED: 0,
      OVERDUE: 0,
    });
  });
});

describe("filterAgentTickets", () => {
  const ROWS = [
    ticket(1, {
      ticketNumber: "SD-1001",
      title: "VPN drops",
      priority: "HIGH",
      status: "OPEN",
      slaStatus: "AT_RISK",
      categoryId: 2,
    }),
    ticket(2, {
      ticketNumber: "SD-1002",
      title: "Printer jam",
      createdByName: "Grace Hopper",
      priority: "LOW",
      status: "NEW",
      categoryId: 1,
      createdAt: "2026-12-10T08:00:00.000Z",
    }),
    ticket(3, {
      ticketNumber: "SD-1003",
      title: "VPN access",
      priority: "HIGH",
      status: "OPEN",
      categoryId: 2,
      createdAt: "2026-12-16T08:00:00.000Z",
    }),
  ];

  it("exposes the URL-backed filter keys", () => {
    expect(AGENT_TICKET_FILTER_KEYS).toEqual([
      "ticketNumber",
      "keyword",
      "status",
      "priority",
      "categoryId",
      "slaStatus",
      "createdFrom",
      "createdTo",
    ]);
  });

  it("applies each filter independently", () => {
    expect(filterAgentTickets(ROWS, { ticketNumber: "1002" }).map((t) => t.id)).toEqual([2]);
    expect(filterAgentTickets(ROWS, { keyword: "vpn" }).map((t) => t.id)).toEqual([1, 3]);
    expect(filterAgentTickets(ROWS, { keyword: "grace hopper" }).map((t) => t.id)).toEqual([2]);
    expect(filterAgentTickets(ROWS, { status: "NEW" }).map((t) => t.id)).toEqual([2]);
    expect(filterAgentTickets(ROWS, { priority: "HIGH" }).map((t) => t.id)).toEqual([1, 3]);
    expect(filterAgentTickets(ROWS, { categoryId: "2" }).map((t) => t.id)).toEqual([1, 3]);
    expect(filterAgentTickets(ROWS, { slaStatus: "AT_RISK" }).map((t) => t.id)).toEqual([1]);
  });

  it("combines filters and applies created-date bounds inclusively", () => {
    expect(
      filterAgentTickets(ROWS, { priority: "HIGH", createdFrom: "2026-12-16" }).map((t) => t.id),
    ).toEqual([1, 3]);
    expect(
      filterAgentTickets(ROWS, { createdTo: "2026-12-16" }).map((t) => t.id),
    ).toEqual([2, 3]);
    expect(filterAgentTickets(ROWS, { status: "OPEN", priority: "LOW" })).toEqual([]);
  });

  it("returns everything when no filter is set", () => {
    expect(filterAgentTickets(ROWS, {})).toHaveLength(3);
  });
});

describe("sortAgentTickets", () => {
  const ROWS = [
    ticket(1, { priority: "LOW", slaDueAt: "2026-12-19T10:00:00.000Z" }),
    ticket(2, { priority: "CRITICAL", slaDueAt: null }),
    ticket(3, { priority: "HIGH", slaDueAt: "2026-12-18T14:00:00.000Z" }),
  ];

  it("sorts priority with critical first ascending and last descending", () => {
    expect(sortAgentTickets(ROWS, "priority", "ASC").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(sortAgentTickets(ROWS, "priority", "DESC").map((t) => t.id)).toEqual([1, 3, 2]);
  });

  it("sorts SLA deadlines ascending with undated tickets always last", () => {
    expect(sortAgentTickets(ROWS, "slaDueAt", "ASC").map((t) => t.id)).toEqual([3, 1, 2]);
    expect(sortAgentTickets(ROWS, "slaDueAt", "DESC").map((t) => t.id)).toEqual([1, 3, 2]);
  });

  it("sorts by date columns and keeps a stable order without sortBy", () => {
    const dated = [
      ticket(1, { updatedAt: "2026-12-17T10:00:00.000Z" }),
      ticket(2, { updatedAt: "2026-12-19T10:00:00.000Z" }),
    ];
    expect(sortAgentTickets(dated, "updatedAt", "DESC").map((t) => t.id)).toEqual([2, 1]);
    expect(sortAgentTickets(dated, "updatedAt", "ASC").map((t) => t.id)).toEqual([1, 2]);
    expect(sortAgentTickets(ROWS, null, "DESC").map((t) => t.id)).toEqual([1, 2, 3]);
  });
});

describe("queue tabs", () => {
  it("defines the four workflow tabs in order", () => {
    expect(QUEUE_TABS.map((tab) => tab.id)).toEqual([
      "new",
      "in-progress",
      "waiting",
      "reopened",
    ]);
    expect(QUEUE_TABS.map((tab) => tab.label)).toEqual([
      "New Assigned",
      "In Progress",
      "Waiting for Employee",
      "Reopened",
    ]);
  });

  it("falls back to the first tab for missing or unknown values", () => {
    expect(parseQueueTab(null)).toBe("new");
    expect(parseQueueTab("")).toBe("new");
    expect(parseQueueTab("bogus")).toBe("new");
    expect(parseQueueTab("waiting")).toBe("waiting");
    expect(parseQueueTab("reopened")).toBe("reopened");
  });

  it("counts dataset tickets per tab", () => {
    const counts = countQueueTabTickets([
      ticket(1, { status: "NEW" }),
      ticket(2, { status: "NEW" }),
      ticket(3, { status: "IN_PROGRESS" }),
      ticket(4, { status: "WAITING_FOR_EMPLOYEE" }),
      ticket(5, { status: "REOPENED" }),
      ticket(6, { status: "RESOLVED" }),
    ]);

    expect(counts).toEqual({
      new: 2,
      "in-progress": 1,
      waiting: 1,
      reopened: 1,
    });
  });
});
