import { describe, expect, it } from "vitest";
import type { TicketResponse } from "@/types/api";
import {
  countAdminTicketSummary,
  filterAdminTickets,
  isAdminTicketOverdue,
  sortAdminTickets,
} from "./model";

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Issue ${id}`,
    description: `Details for issue ${id}`,
    categoryId: 1,
    categoryName: "Hardware",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 2,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: "2099-01-01T00:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const NOW = new Date("2026-12-20T12:00:00.000Z");

const TICKETS: TicketResponse[] = [
  ticket(1, {
    status: "NEW",
    priority: "CRITICAL",
    slaStatus: "BREACHED",
    slaDueAt: "2026-12-19T00:00:00.000Z",
    departmentId: 1,
    departmentName: "Service Desk",
    categoryId: 2,
    categoryName: "Network",
    assignedToId: null,
    assignedToName: null,
    createdById: 8,
    createdByName: "Bob Builder",
    createdAt: "2026-12-05T10:00:00.000Z",
  }),
  ticket(2, {
    status: "OPEN",
    priority: "HIGH",
    slaStatus: "ON_TRACK",
    slaDueAt: "2026-12-19T00:00:00.000Z",
    createdAt: "2026-12-04T10:00:00.000Z",
  }),
  ticket(3, {
    status: "IN_PROGRESS",
    priority: "LOW",
    slaStatus: "ON_TRACK",
    slaDueAt: "2026-12-25T00:00:00.000Z",
    departmentId: 3,
    departmentName: "Finance",
    categoryId: 3,
    categoryName: "Email",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-03T10:00:00.000Z",
  }),
  ticket(4, {
    status: "WAITING_FOR_EMPLOYEE",
    priority: "MEDIUM",
    slaStatus: "AT_RISK",
    slaDueAt: "2026-12-21T00:00:00.000Z",
    createdAt: "2026-12-02T10:00:00.000Z",
  }),
  ticket(5, {
    status: "RESOLVED",
    priority: "MEDIUM",
    slaStatus: "BREACHED",
    slaDueAt: "2026-12-01T00:00:00.000Z",
    createdAt: "2026-12-01T10:00:00.000Z",
  }),
  ticket(6, {
    status: "CLOSED",
    priority: "HIGH",
    slaStatus: "MET",
    slaDueAt: null,
    createdAt: "2026-11-30T10:00:00.000Z",
  }),
  ticket(7, {
    status: "CANCELLED",
    priority: "LOW",
    slaStatus: "BREACHED",
    slaDueAt: "2026-11-29T00:00:00.000Z",
    assignedToId: null,
    assignedToName: null,
    createdAt: "2026-11-29T10:00:00.000Z",
  }),
];

describe("isAdminTicketOverdue", () => {
  it("flags active breached or past-due tickets and ignores terminal tickets", () => {
    expect(isAdminTicketOverdue(TICKETS[0], NOW)).toBe(true);
    expect(isAdminTicketOverdue(TICKETS[1], NOW)).toBe(true);
    expect(isAdminTicketOverdue(TICKETS[2], NOW)).toBe(false);
    expect(isAdminTicketOverdue(TICKETS[4], NOW)).toBe(false);
    expect(isAdminTicketOverdue(TICKETS[6], NOW)).toBe(false);
  });
});

describe("countAdminTicketSummary", () => {
  it("counts each summary card from the full ticket set", () => {
    expect(countAdminTicketSummary(TICKETS, NOW)).toEqual({
      total: 7,
      newTickets: 1,
      inProgress: 1,
      waitingForEmployee: 1,
      resolved: 1,
      closed: 1,
      overdue: 2,
    });
  });
});

describe("filterAdminTickets", () => {
  it("filters by SLA status", () => {
    expect(
      filterAdminTickets(TICKETS, { slaStatus: "BREACHED" }).map((t) => t.id),
    ).toEqual([1, 5, 7]);
    expect(
      filterAdminTickets(TICKETS, { slaStatus: "AT_RISK" }).map((t) => t.id),
    ).toEqual([4]);
  });

  it("filters by department, category, creator, agent and creation date", () => {
    expect(
      filterAdminTickets(TICKETS, { departmentId: "3" }).map((t) => t.id),
    ).toEqual([3]);
    expect(
      filterAdminTickets(TICKETS, { categoryId: "2" }).map((t) => t.id),
    ).toEqual([1]);
    expect(
      filterAdminTickets(TICKETS, { createdById: "8" }).map((t) => t.id),
    ).toEqual([1]);
    expect(
      filterAdminTickets(TICKETS, { assignedToId: "unassigned" }).map(
        (t) => t.id,
      ),
    ).toEqual([1, 7]);
    expect(
      filterAdminTickets(TICKETS, {
        createdFrom: "2026-12-03",
        createdTo: "2026-12-04",
      }).map((t) => t.id),
    ).toEqual([2, 3]);
  });

  it("matches ticket number and keyword independently", () => {
    expect(
      filterAdminTickets(TICKETS, { ticketNumber: "1003" }).map((t) => t.id),
    ).toEqual([3]);
    expect(
      filterAdminTickets(TICKETS, { keyword: "bob" }).map((t) => t.id),
    ).toEqual([1]);
  });
});

describe("sortAdminTickets", () => {
  it("sorts by priority, status and dates", () => {
    expect(
      sortAdminTickets(TICKETS, "priority", "ASC")
        .slice(0, 3)
        .map((t) => t.priority),
    ).toEqual(["CRITICAL", "HIGH", "HIGH"]);
    expect(
      sortAdminTickets(TICKETS, "createdAt", "DESC").map((t) => t.id),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(
      sortAdminTickets(TICKETS, "ticketNumber", "ASC").map((t) => t.id),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
