import { describe, expect, it } from "vitest";
import type { TicketResponse, UserDetailResponse } from "@/types/api";
import {
  agentHasActiveWorkload,
  buildAgentDirectoryRows,
  buildAgentStats,
  buildAgentWorkloadRows,
  sortAgentDirectoryRows,
} from "./model";

const NOW = new Date("2026-12-18T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;

function iso(offsetHours: number): string {
  return new Date(NOW.getTime() + offsetHours * HOUR).toISOString();
}

function agent(
  overrides: Partial<UserDetailResponse> & Pick<UserDetailResponse, "id">,
): UserDetailResponse {
  return {
    fullName: `Agent ${overrides.id}`,
    email: `agent${overrides.id}@company.com`,
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
    ...overrides,
  };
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
    assignedToId: null,
    assignedToName: null,
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: iso(-48),
    updatedAt: iso(-48),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const AGENTS: UserDetailResponse[] = [
  agent({ id: 11, fullName: "Grace Hopper", email: "grace@company.com" }),
  agent({ id: 12, fullName: "Alan Turing", email: "alan@company.com" }),
  agent({
    id: 13,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "INACTIVE",
  }),
];

const TICKETS: TicketResponse[] = [
  ticket({
    id: 1,
    priority: "HIGH",
    status: "NEW",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaDueAt: iso(10),
    slaStatus: "ON_TRACK",
  }),
  ticket({
    id: 2,
    priority: "CRITICAL",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaDueAt: iso(-2),
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 3,
    priority: "MEDIUM",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: iso(-30),
    updatedAt: iso(-20),
    resolvedAt: iso(-20),
    slaDueAt: iso(-10),
    slaStatus: "MET",
  }),
  ticket({
    id: 4,
    priority: "LOW",
    status: "CLOSED",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: iso(-40),
    updatedAt: iso(-34),
    resolvedAt: iso(-34),
    slaDueAt: iso(-36),
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 5,
    priority: "MEDIUM",
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    slaDueAt: iso(6),
    slaStatus: "AT_RISK",
  }),
  ticket({
    id: 6,
    priority: "HIGH",
    status: "NEW",
    assignedToId: 99,
    assignedToName: "Other Dept Agent",
  }),
  ticket({ id: 7, status: "NEW" }),
];

describe("buildAgentDirectoryRows", () => {
  it("aggregates roster agents only, including zero-ticket and inactive agents", () => {
    const rows = buildAgentDirectoryRows(AGENTS, TICKETS, NOW);

    expect(rows.map((row) => row.agentId).sort()).toEqual([11, 12, 13]);

    const grace = rows.find((row) => row.agentId === 11);
    expect(grace).toMatchObject({
      agentName: "Grace Hopper",
      email: "grace@company.com",
      status: "ACTIVE",
      assignedTickets: 2,
      inProgressTickets: 1,
      resolvedTickets: 1,
      overdueTickets: 1,
    });

    const alan = rows.find((row) => row.agentId === 12);
    expect(alan).toMatchObject({
      assignedTickets: 1,
      inProgressTickets: 0,
      resolvedTickets: 1,
      overdueTickets: 0,
    });

    const ada = rows.find((row) => row.agentId === 13);
    expect(ada).toMatchObject({
      status: "INACTIVE",
      assignedTickets: 0,
      inProgressTickets: 0,
      resolvedTickets: 0,
      overdueTickets: 0,
    });
  });

  it("sorts by supported columns in either direction", () => {
    const rows = buildAgentDirectoryRows(AGENTS, TICKETS, NOW);

    expect(
      sortAgentDirectoryRows(rows, "agentName", "ASC").map(
        (row) => row.agentName,
      ),
    ).toEqual(["Ada Lovelace", "Alan Turing", "Grace Hopper"]);

    expect(
      sortAgentDirectoryRows(rows, "assignedTickets", "DESC").map(
        (row) => row.agentId,
      ),
    ).toEqual([11, 12, 13]);

    expect(
      sortAgentDirectoryRows(rows, "assignedTickets", "ASC").map(
        (row) => row.agentId,
      ),
    ).toEqual([13, 12, 11]);

    expect(
      sortAgentDirectoryRows(rows, "resolvedTickets", "DESC").map(
        (row) => row.resolvedTickets,
      ),
    ).toEqual([1, 1, 0]);

    expect(
      sortAgentDirectoryRows(rows, "overdueTickets", "DESC")[0]?.agentId,
    ).toBe(11);

    expect(
      sortAgentDirectoryRows(rows, "email", "ASC").map((row) => row.email),
    ).toEqual([
      "ada@company.com",
      "alan@company.com",
      "grace@company.com",
    ]);
  });
});

describe("buildAgentStats", () => {
  it("computes active lists, workload counts, SLA compliance and resolution time", () => {
    const grace = buildAgentStats(AGENTS[0], TICKETS, NOW);

    expect(grace.activeTickets).toBe(2);
    expect(grace.activeTicketList.map((item) => item.id).sort()).toEqual([
      1, 2,
    ]);
    expect(grace.recentlyResolved.map((item) => item.id)).toEqual([3]);
    expect(grace.assignedTickets).toBe(2);
    expect(grace.inProgressTickets).toBe(1);
    expect(grace.waitingForEmployeeTickets).toBe(0);
    expect(grace.resolvedTickets).toBe(1);
    expect(grace.overdueTickets).toBe(1);
    expect(grace.averageResolutionHours).toBeCloseTo(10);
    expect(grace.priorityCounts).toEqual({
      LOW: 0,
      MEDIUM: 0,
      HIGH: 1,
      CRITICAL: 1,
    });
    expect(grace.statusCounts.NEW).toBe(1);
    expect(grace.statusCounts.IN_PROGRESS).toBe(1);
    expect(grace.statusCounts.RESOLVED).toBe(0);
    expect(grace.sla).toEqual({
      trackedTickets: 3,
      metTickets: 2,
      breachedTickets: 1,
      complianceRate: 67,
    });
  });

  it("handles agents with no tickets and no SLA-tracked tickets", () => {
    const ada = buildAgentStats(AGENTS[2], [], NOW);

    expect(ada.activeTickets).toBe(0);
    expect(ada.resolvedTickets).toBe(0);
    expect(ada.averageResolutionHours).toBeNull();
    expect(ada.activeTicketList).toEqual([]);
    expect(ada.recentlyResolved).toEqual([]);
    expect(ada.sla).toEqual({
      trackedTickets: 0,
      metTickets: 0,
      breachedTickets: 0,
      complianceRate: null,
    });
  });

  it("excludes cancelled and N/A tickets from SLA tracking", () => {
    const tickets = [
      ticket({
        id: 1,
        status: "CANCELLED",
        assignedToId: 11,
        slaDueAt: iso(-10),
        slaStatus: "N/A",
      }),
      ticket({
        id: 2,
        status: "NEW",
        assignedToId: 11,
        slaDueAt: null,
        slaStatus: "N/A",
      }),
      ticket({
        id: 3,
        status: "NEW",
        assignedToId: 11,
        slaDueAt: iso(5),
        slaStatus: "ON_TRACK",
      }),
    ];
    const grace = buildAgentStats(AGENTS[0], tickets, NOW);

    expect(grace.sla).toEqual({
      trackedTickets: 1,
      metTickets: 1,
      breachedTickets: 0,
      complianceRate: 100,
    });
    expect(grace.activeTickets).toBe(2);
    expect(grace.statusCounts.CANCELLED).toBe(0);
  });

  it("orders recently resolved tickets newest first and caps the list", () => {
    const tickets = Array.from({ length: 7 }, (_, index) =>
      ticket({
        id: index + 1,
        status: "RESOLVED",
        assignedToId: 11,
        resolvedAt: iso(-index),
        createdAt: iso(-100 - index),
        slaDueAt: iso(5),
      }),
    );
    const grace = buildAgentStats(AGENTS[0], tickets, NOW);

    expect(grace.recentlyResolved.map((item) => item.id)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(grace.resolvedTickets).toBe(7);
  });
});

describe("buildAgentWorkloadRows", () => {
  it("returns one row per roster agent with zero-ticket agents flagged empty", () => {
    const rows = buildAgentWorkloadRows(AGENTS, TICKETS, NOW);

    expect(rows).toHaveLength(3);
    const grace = rows.find((row) => row.agentId === 11);
    const ada = rows.find((row) => row.agentId === 13);

    expect(grace).toMatchObject({
      activeTickets: 2,
      resolvedTickets: 1,
      overdueTickets: 1,
    });
    expect(grace?.priorityCounts.HIGH).toBe(1);
    expect(grace?.averageResolutionHours).toBeCloseTo(10);
    expect(agentHasActiveWorkload(grace!)).toBe(true);

    expect(ada).toMatchObject({
      activeTickets: 0,
      resolvedTickets: 0,
      overdueTickets: 0,
      averageResolutionHours: null,
    });
    expect(agentHasActiveWorkload(ada!)).toBe(false);
  });
});
