import { describe, expect, it } from "vitest";
import type { TicketResponse } from "@/types/api";
import {
  buildAgentPerformance,
  buildSlaBuckets,
  buildTicketsCsv,
  buildVolumeSeries,
  countTicketsByManagerPriority,
  countTicketsByManagerStatus,
  filterTicketsByDateRange,
  formatDurationHours,
  summarizeManagerTickets,
} from "./model";

const NOW = new Date("2026-12-18T12:00:00.000Z");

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
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket({
    id: 1,
    ticketNumber: "TKT-1",
    title: "Laptop won't boot",
    categoryName: "Hardware",
    priority: "HIGH",
    status: "NEW",
    createdAt: "2026-12-10T09:00:00.000Z",
  }),
  ticket({
    id: 2,
    ticketNumber: "TKT-2",
    title: "VPN disconnects",
    status: "IN_PROGRESS",
    priority: "MEDIUM",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-01T00:00:00.000Z",
    slaDueAt: "2026-12-20T00:00:00.000Z",
    slaStatus: "ON_TRACK",
  }),
  ticket({
    id: 3,
    ticketNumber: "TKT-3",
    title: "Mailbox full",
    status: "WAITING_FOR_EMPLOYEE",
    priority: "LOW",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-11T12:00:00.000Z",
    slaDueAt: "2026-12-12T00:00:00.000Z",
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 4,
    ticketNumber: "TKT-4",
    title: "Printer jam",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-01T00:00:00.000Z",
    resolvedAt: "2026-12-01T12:00:00.000Z",
    slaDueAt: "2026-12-10T00:00:00.000Z",
    slaStatus: "ON_TRACK",
  }),
  ticket({
    id: 5,
    ticketNumber: "TKT-5",
    title: "Old laptop return",
    status: "CLOSED",
    priority: "CRITICAL",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-01T00:00:00.000Z",
    resolvedAt: "2026-12-01T06:00:00.000Z",
    slaDueAt: "2026-12-01T04:00:00.000Z",
    slaStatus: "BREACHED",
  }),
];

describe("manager dashboard model", () => {
  it("filters tickets inclusively by the selected local date range", () => {
    const filtered = filterTicketsByDateRange(TICKETS, {
      from: "2026-12-10",
      to: "2026-12-11",
    });

    expect(filtered.map((row) => row.id)).toEqual([1, 3]);
  });

  it("returns every ticket when the range is empty", () => {
    expect(filterTicketsByDateRange(TICKETS, { from: "", to: "" })).toHaveLength(
      5,
    );
  });

  it("counts status and priority values across the dataset", () => {
    const statuses = countTicketsByManagerStatus(TICKETS);
    expect(statuses).toMatchObject({
      NEW: 1,
      IN_PROGRESS: 1,
      WAITING_FOR_EMPLOYEE: 1,
      RESOLVED: 1,
      CLOSED: 1,
    });

    const priorities = countTicketsByManagerPriority(TICKETS);
    expect(priorities).toMatchObject({
      LOW: 1,
      MEDIUM: 2,
      HIGH: 1,
      CRITICAL: 1,
    });
  });

  it("summarizes the eight department cards and SLA compliance", () => {
    expect(summarizeManagerTickets(TICKETS, NOW)).toEqual({
      totalTickets: 5,
      newTickets: 1,
      unassignedTickets: 1,
      inProgressTickets: 1,
      waitingForEmployeeTickets: 1,
      resolvedTickets: 2,
      overdueTickets: 1,
      slaComplianceRate: 50,
    });
  });

  it("reports no SLA rate when tickets have no SLA target", () => {
    const summary = summarizeManagerTickets([TICKETS[0]], NOW);
    expect(summary.slaComplianceRate).toBeNull();
  });

  it("excludes cancelled tickets from SLA compliance and SLA buckets", () => {
    const cancelledNotApplicable = ticket({
      id: 6,
      status: "CANCELLED",
      slaDueAt: "2026-12-20T00:00:00.000Z",
      slaStatus: "N/A" as TicketResponse["slaStatus"],
    });
    const cancelledBreached = ticket({
      id: 7,
      status: "CANCELLED",
      slaDueAt: "2026-12-01T00:00:00.000Z",
      slaStatus: "BREACHED",
    });

    expect(
      summarizeManagerTickets(
        [cancelledNotApplicable, cancelledBreached],
        NOW,
      ).slaComplianceRate,
    ).toBeNull();
    expect(
      buildSlaBuckets([cancelledNotApplicable, cancelledBreached], NOW),
    ).toEqual([
      { key: "ON_TRACK", label: "On Track", count: 0 },
      { key: "AT_RISK", label: "At Risk", count: 0 },
      { key: "BREACHED", label: "Breached", count: 0 },
      { key: "NO_SLA", label: "No SLA", count: 2 },
    ]);
  });

  it("builds a daily volume series, filling gaps inside a selected range", () => {
    const series = buildVolumeSeries(
      [TICKETS[0], TICKETS[1], ticket({ id: 9, createdAt: "2026-12-10T15:00:00.000Z" })],
      { from: "2026-12-10", to: "2026-12-12" },
    );

    expect(series).toEqual([
      { key: "2026-12-10", label: "Dec 10", count: 2 },
      { key: "2026-12-11", label: "Dec 11", count: 0 },
      { key: "2026-12-12", label: "Dec 12", count: 0 },
    ]);
  });

  it("derives agent workload, performance and average resolution time", () => {
    expect(buildAgentPerformance(TICKETS, NOW)).toEqual([
      {
        agentId: 12,
        agentName: "Alan Turing",
        assignedTickets: 1,
        inProgressTickets: 0,
        resolvedTickets: 1,
        overdueTickets: 1,
        averageResolutionHours: 6,
      },
      {
        agentId: 11,
        agentName: "Grace Hopper",
        assignedTickets: 1,
        inProgressTickets: 1,
        resolvedTickets: 1,
        overdueTickets: 0,
        averageResolutionHours: 12,
      },
    ]);
  });

  it("formats resolution durations in minutes or hours", () => {
    expect(formatDurationHours(null)).toBe("—");
    expect(formatDurationHours(0.5)).toBe("30m");
    expect(formatDurationHours(2.5)).toBe("2.5h");
    expect(formatDurationHours(12)).toBe("12h");
  });

  it("buckets tickets into SLA performance states", () => {
    const atRisk = ticket({
      id: 6,
      slaDueAt: "2026-12-18T13:00:00.000Z",
      slaStatus: "AT_RISK",
    });

    expect(buildSlaBuckets([...TICKETS, atRisk], NOW)).toEqual([
      { key: "ON_TRACK", label: "On Track", count: 2 },
      { key: "AT_RISK", label: "At Risk", count: 1 },
      { key: "BREACHED", label: "Breached", count: 2 },
      { key: "NO_SLA", label: "No SLA", count: 1 },
    ]);
  });

  it("neutralizes spreadsheet formulas in every exported text cell", () => {
    const csv = buildTicketsCsv([
      ticket({
        id: 1,
        title: "=HYPERLINK(\"https://invalid.example\",\"click\")",
        createdByName: "  +SUM(1,1)",
        assignedToName: "@cmd",
      }),
      ticket({
        id: 2,
        title: "\t=1+1",
      }),
    ]);

    expect(csv).toContain(
      "'=HYPERLINK(\"\"https://invalid.example\"\",\"\"click\"\")",
    );
    expect(csv).toContain("'  +SUM(1,1)");
    expect(csv).toContain("'@cmd");
    expect(csv).toContain("'\t=1+1");
  });

  it("escapes CSV values and includes ticket columns", () => {
    const csv = buildTicketsCsv([
      ticket({
        id: 1,
        ticketNumber: "TKT-1",
        title: 'VPN, "critical" outage',
        categoryName: "Network",
        createdByName: "Ada Lovelace",
      }),
    ]);

    const [header, row] = csv.split("\n");
    expect(header).toBe(
      "Ticket Number,Subject,Priority,Status,Category,Department,Created By,Assigned Agent,Created At,SLA Deadline,Resolved At",
    );
    expect(row).toContain('"VPN, ""critical"" outage"');
    expect(row).toContain("Unassigned");
    expect(row).toContain("TKT-1");
  });
});
