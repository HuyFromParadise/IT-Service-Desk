import { describe, expect, it } from "vitest";
import {
  parseTableState,
  serializeTableState,
  type TableState,
} from "@/hooks/use-table-state";
import type { TicketResponse } from "@/types/api";
import {
  buildTicketDetailHref,
  countMyRequestSummary,
  filterMyTickets,
  MY_REQUESTS_FILTER_KEYS,
  MY_REQUESTS_TABLE_DEFAULTS,
  sortMyTickets,
} from "./filters";

function makeTicket(
  overrides: Partial<TicketResponse> &
    Pick<TicketResponse, "id" | "ticketNumber" | "title">,
): TicketResponse {
  return {
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  makeTicket({
    id: 1,
    ticketNumber: "SD-1001",
    title: "VPN disconnects every 10 minutes",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-17T10:00:00.000Z",
  }),
  makeTicket({
    id: 2,
    ticketNumber: "SD-1002",
    title: "Printer jam on floor 3",
    categoryId: 2,
    categoryName: "Hardware",
    priority: "LOW",
    status: "NEW",
    createdAt: "2026-12-12T10:00:00.000Z",
    updatedAt: "2026-12-12T10:00:00.000Z",
  }),
  makeTicket({
    id: 3,
    ticketNumber: "SD-1003",
    title: "VPN access request for contractor",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-15T10:00:00.000Z",
    updatedAt: "2026-12-15T10:00:00.000Z",
  }),
  makeTicket({
    id: 4,
    ticketNumber: "SD-1004",
    title: "Email account locked",
    categoryId: 3,
    categoryName: "Access",
    priority: "CRITICAL",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-18T10:00:00.000Z",
    updatedAt: "2026-12-18T12:00:00.000Z",
  }),
  makeTicket({
    id: 5,
    ticketNumber: "SD-1005",
    title: "Old laptop return",
    categoryId: 2,
    categoryName: "Hardware",
    priority: "LOW",
    status: "CLOSED",
    createdAt: "2026-12-16T10:00:00.000Z",
    updatedAt: "2026-12-16T10:00:00.000Z",
  }),
  makeTicket({
    id: 6,
    ticketNumber: "SD-1006",
    title: "VPN still dropping on Wi-Fi",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "REOPENED",
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-17T15:00:00.000Z",
  }),
];

describe("my requests URL state", () => {
  it("serializes and parses every filter alongside pagination and sorting", () => {
    const state: TableState = {
      page: 2,
      size: 20,
      sortBy: "createdAt",
      direction: "ASC",
      filters: {
        ticketNumber: "SD-1001",
        subject: "VPN",
        categoryId: "1",
        status: "IN_PROGRESS",
        priority: "HIGH",
        createdFrom: "2026-12-01",
        createdTo: "2026-12-18",
      },
    };

    const query = serializeTableState(state, MY_REQUESTS_TABLE_DEFAULTS);

    expect(query).toBe(
      "page=2&size=20&sortBy=createdAt&direction=ASC&ticketNumber=SD-1001&subject=VPN&categoryId=1&status=IN_PROGRESS&priority=HIGH&createdFrom=2026-12-01&createdTo=2026-12-18",
    );
    expect(parseTableState(query, MY_REQUESTS_TABLE_DEFAULTS)).toEqual(state);
    expect(MY_REQUESTS_FILTER_KEYS).toEqual([
      "ticketNumber",
      "subject",
      "categoryId",
      "status",
      "priority",
      "createdFrom",
      "createdTo",
    ]);
  });

  it("ignores the ticket detail param and unknown query params", () => {
    expect(
      parseTableState("?ticket=11&action=comment&status=OPEN", MY_REQUESTS_TABLE_DEFAULTS),
    ).toEqual({
      page: 1,
      size: 10,
      sortBy: "updatedAt",
      direction: "DESC",
      filters: { status: "OPEN" },
    });
  });
});

describe("countMyRequestSummary", () => {
  it("counts every request in total and groups by the spec card statuses", () => {
    expect(countMyRequestSummary(TICKETS)).toEqual({
      total: 6,
      NEW: 1,
      OPEN: 0,
      IN_PROGRESS: 1,
      WAITING_FOR_EMPLOYEE: 1,
      RESOLVED: 1,
      CLOSED: 1,
    });
  });

  it("returns zeroes for an empty ticket list", () => {
    expect(countMyRequestSummary([])).toEqual({
      total: 0,
      NEW: 0,
      OPEN: 0,
      IN_PROGRESS: 0,
      WAITING_FOR_EMPLOYEE: 0,
      RESOLVED: 0,
      CLOSED: 0,
    });
  });
});

describe("filterMyTickets", () => {
  it("returns all tickets when no filters are active", () => {
    expect(filterMyTickets(TICKETS, {})).toEqual(TICKETS);
  });

  it("matches ticket number and subject case-insensitively on partial text", () => {
    expect(
      filterMyTickets(TICKETS, { ticketNumber: "sd-1003" }).map((t) => t.id),
    ).toEqual([3]);
    expect(
      filterMyTickets(TICKETS, { subject: "vpn" }).map((t) => t.id),
    ).toEqual([1, 3, 6]);
  });

  it("combines category, status and priority filters", () => {
    expect(
      filterMyTickets(TICKETS, {
        categoryId: "1",
        status: "IN_PROGRESS",
        priority: "HIGH",
      }).map((t) => t.id),
    ).toEqual([1]);

    expect(
      filterMyTickets(TICKETS, {
        categoryId: "1",
        status: "IN_PROGRESS",
        priority: "LOW",
      }),
    ).toEqual([]);
  });

  it("filters creation dates inclusively and returns empty when none match", () => {
    expect(
      filterMyTickets(TICKETS, {
        createdFrom: "2026-12-12",
        createdTo: "2026-12-15",
      }).map((t) => t.id),
    ).toEqual([2, 3]);

    expect(
      filterMyTickets(TICKETS, {
        createdFrom: "2026-12-10",
        createdTo: "2026-12-10",
      }).map((t) => t.id),
    ).toEqual([1]);

    expect(
      filterMyTickets(TICKETS, { subject: "does not exist" }),
    ).toEqual([]);
  });

  it("treats a blank or invalid filter value as inactive", () => {
    expect(
      filterMyTickets(TICKETS, {
        ticketNumber: "  ",
        subject: "",
        categoryId: "",
        status: "",
        priority: "",
        createdFrom: "not-a-date",
        createdTo: "",
      }),
    ).toEqual(TICKETS);
  });
});

describe("sortMyTickets", () => {
  it("sorts by created date in both directions", () => {
    expect(
      sortMyTickets(TICKETS, "createdAt", "DESC").map((t) => t.id),
    ).toEqual([4, 6, 5, 3, 2, 1]);
    expect(
      sortMyTickets(TICKETS, "createdAt", "ASC").map((t) => t.id),
    ).toEqual([1, 2, 3, 5, 6, 4]);
  });

  it("sorts priorities by urgency rather than alphabetically", () => {
    expect(
      sortMyTickets(TICKETS, "priority", "DESC").map((t) => t.priority),
    ).toEqual(["CRITICAL", "HIGH", "HIGH", "MEDIUM", "LOW", "LOW"]);
  });

  it("sorts ticket numbers, titles and statuses with a default fallback", () => {
    expect(
      sortMyTickets(TICKETS, "ticketNumber", "ASC").map((t) => t.ticketNumber),
    ).toEqual([
      "SD-1001",
      "SD-1002",
      "SD-1003",
      "SD-1004",
      "SD-1005",
      "SD-1006",
    ]);
    expect(
      sortMyTickets(TICKETS, "title", "ASC")[0]?.title,
    ).toBe("Email account locked");
    expect(
      sortMyTickets(TICKETS, "unknownField", "DESC").map((t) => t.id),
    ).toEqual([4, 6, 1, 5, 3, 2]);
  });
});

describe("buildTicketDetailHref", () => {
  it("preserves the current list query while opening a ticket", () => {
    expect(buildTicketDetailHref(7, null, "status=OPEN&page=2")).toBe(
      "/employee/my-requests?status=OPEN&page=2&ticket=7",
    );
  });

  it("sets or clears the detail action and overwrites an existing ticket id", () => {
    expect(
      buildTicketDetailHref(7, "comment", "ticket=3&action=history&status=OPEN"),
    ).toBe("/employee/my-requests?ticket=7&action=comment&status=OPEN");
    expect(
      buildTicketDetailHref(7, null, "ticket=3&action=history&status=OPEN"),
    ).toBe("/employee/my-requests?ticket=7&status=OPEN");
  });
});
