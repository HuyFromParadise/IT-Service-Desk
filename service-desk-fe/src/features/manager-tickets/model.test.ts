import { describe, expect, it } from "vitest";
import type { TicketResponse } from "@/types/api";
import {
  countManagerTicketSummary,
  filterManagerTickets,
  sortManagerTickets,
  type ManagerTicketFilters,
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
