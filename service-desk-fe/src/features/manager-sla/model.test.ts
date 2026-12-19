import { describe, expect, it } from "vitest";
import type { SlaComplianceDto, TicketResponse } from "@/types/api";
import {
  buildSlaCsv,
  buildSlaRows,
  computeLiveSlaStatus,
  filterSlaTickets,
  getBreachedTickets,
  sortSlaTickets,
  summarizeSlaTickets,
  type SlaFilters,
} from "./model";

const NOW = new Date("2026-12-18T23:30:00.000Z");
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
    slaDueAt: iso(HOUR),
    slaStatus: "ON_TRACK",
    createdAt: iso(-24 * HOUR),
    updatedAt: iso(-24 * HOUR),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const COMPLIANCE: SlaComplianceDto = {
  totalTrackedTickets: 9,
  responseMetCount: 5,
  responseBreachedCount: 4,
  responseComplianceRate: 55.56,
  resolutionMetCount: 6,
  resolutionBreachedCount: 3,
  resolutionComplianceRate: 66.67,
};

describe("computeLiveSlaStatus", () => {
  it("matches backend boundary semantics for active tickets", () => {
    expect(
      computeLiveSlaStatus(ticket({ id: 1, slaDueAt: NOW.toISOString() }), NOW),
    ).toBe("AT_RISK");
    expect(
      computeLiveSlaStatus(ticket({ id: 2, slaDueAt: iso(2 * HOUR) }), NOW),
    ).toBe("ON_TRACK");
    expect(
      computeLiveSlaStatus(ticket({ id: 3, slaDueAt: iso(2 * HOUR - 1) }), NOW),
    ).toBe("AT_RISK");
    expect(
      computeLiveSlaStatus(ticket({ id: 4, slaDueAt: iso(-1) }), NOW),
    ).toBe("BREACHED");
  });

  it("classifies resolved, closed, cancelled and unscheduled tickets", () => {
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 5,
          status: "RESOLVED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-1 * HOUR),
        }),
        NOW,
      ),
    ).toBe("BREACHED");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 55,
          status: "RESOLVED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-3 * HOUR),
        }),
        NOW,
      ),
    ).toBe("MET");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 6,
          status: "CLOSED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-1 * HOUR),
        }),
        NOW,
      ),
    ).toBe("BREACHED");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 7,
          status: "CANCELLED",
          slaDueAt: iso(HOUR),
        }),
        NOW,
      ),
    ).toBe("N/A");
    expect(
      computeLiveSlaStatus(ticket({ id: 8, slaDueAt: null }), NOW),
    ).toBe("N/A");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 9,
          status: "CLOSED",
          slaDueAt: iso(-HOUR),
          resolvedAt: null,
        }),
        NOW,
      ),
    ).toBe("BREACHED");
  });

  it("derives terminal states from resolvedAt and ignores stale slaStatus", () => {
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 10,
          status: "CLOSED",
          slaDueAt: iso(2 * HOUR),
          resolvedAt: null,
          slaStatus: "BREACHED",
        }),
        NOW,
      ),
    ).toBe("MET");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 11,
          status: "RESOLVED",
          slaDueAt: iso(-2 * HOUR),
          resolvedAt: iso(-HOUR),
          slaStatus: "ON_TRACK",
        }),
        NOW,
      ),
    ).toBe("BREACHED");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 12,
          status: "IN_PROGRESS",
          slaDueAt: iso(10 * HOUR),
          slaStatus: "BREACHED",
        }),
        NOW,
      ),
    ).toBe("ON_TRACK");
    expect(
      computeLiveSlaStatus(
        ticket({
          id: 13,
          status: "IN_PROGRESS",
          slaDueAt: iso(HOUR),
          slaStatus: "ON_TRACK",
        }),
        NOW,
      ),
    ).toBe("AT_RISK");
  });
});

const TICKETS: TicketResponse[] = [
  ticket({
    id: 1,
    status: "NEW",
    priority: "HIGH",
    slaDueAt: NOW.toISOString(),
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
  ticket({
    id: 2,
    status: "IN_PROGRESS",
    priority: "MEDIUM",
    slaDueAt: iso(2 * HOUR),
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket({
    id: 3,
    status: "IN_PROGRESS",
    priority: "CRITICAL",
    slaDueAt: iso(2 * HOUR - 1),
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
  ticket({
    id: 4,
    status: "WAITING_FOR_EMPLOYEE",
    priority: "LOW",
    slaDueAt: iso(-1),
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket({
    id: 5,
    status: "RESOLVED",
    slaDueAt: iso(-2 * HOUR),
    resolvedAt: iso(-HOUR),
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
  ticket({
    id: 6,
    status: "CLOSED",
    slaDueAt: iso(-2 * HOUR),
    resolvedAt: iso(-HOUR),
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket({
    id: 7,
    status: "CANCELLED",
    slaDueAt: iso(HOUR),
    assignedToId: null,
    assignedToName: null,
  }),
  ticket({
    id: 8,
    status: "NEW",
    slaDueAt: null,
    assignedToId: null,
    assignedToName: null,
  }),
  ticket({
    id: 9,
    status: "CLOSED",
    slaDueAt: iso(-HOUR),
    resolvedAt: null,
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
];

describe("summarizeSlaTickets", () => {
  it("counts live statuses and merges API breach totals", () => {
    expect(summarizeSlaTickets(TICKETS, COMPLIANCE, NOW)).toEqual({
      total: 9,
      onTrack: 1,
      atRisk: 2,
      breached: 4,
      met: 0,
      notApplicable: 2,
      responseBreaches: 4,
      resolutionBreaches: 3,
    });
  });

  it("handles a missing compliance snapshot", () => {
    expect(
      summarizeSlaTickets([TICKETS[0]], undefined, NOW),
    ).toEqual({
      total: 1,
      onTrack: 0,
      atRisk: 1,
      breached: 0,
      met: 0,
      notApplicable: 0,
      responseBreaches: 0,
      resolutionBreaches: 0,
    });
  });
});

describe("filterSlaTickets", () => {
  const base: SlaFilters = {
    priority: "",
    assignedToId: "",
    slaStatus: "",
    deadlineFrom: "",
    deadlineTo: "",
  };

  it("filters by priority, agent, live SLA status and deadline range", () => {
    expect(
      filterSlaTickets(TICKETS, { ...base, priority: "CRITICAL" }, NOW).map(
        (item) => item.id,
      ),
    ).toEqual([3]);

    expect(
      filterSlaTickets(TICKETS, { ...base, assignedToId: "12" }, NOW).map(
        (item) => item.id,
      ),
    ).toEqual([2, 4, 6]);

    expect(
      filterSlaTickets(TICKETS, { ...base, assignedToId: "unassigned" }, NOW).map(
        (item) => item.id,
      ),
    ).toEqual([7, 8]);

    expect(
      filterSlaTickets(TICKETS, { ...base, slaStatus: "AT_RISK" }, NOW).map(
        (item) => item.id,
      ),
    ).toEqual([1, 3]);

    expect(
      filterSlaTickets(TICKETS, { ...base, slaStatus: "BREACHED" }, NOW).map(
        (item) => item.id,
      ),
    ).toEqual([4, 5, 6, 9]);

    expect(
      filterSlaTickets(
        TICKETS,
        { ...base, deadlineFrom: "2026-12-18", deadlineTo: "2026-12-18" },
        NOW,
      ).map((item) => item.id),
    ).toEqual([1, 4, 5, 6, 9]);

    expect(
      filterSlaTickets(
        TICKETS,
        { ...base, deadlineFrom: "2026-12-19", deadlineTo: "2026-12-19" },
        NOW,
      ).map((item) => item.id),
    ).toEqual([2, 3, 7]);
  });

  it("rejects invalid deadline ranges without dropping open tickets", () => {
    const filters = { ...base, deadlineFrom: "not-a-date" };
    expect(filterSlaTickets(TICKETS, filters, NOW)).toHaveLength(9);
  });
});

describe("buildSlaRows and CSV export", () => {
  const base: SlaFilters = {
    priority: "",
    assignedToId: "",
    slaStatus: "",
    deadlineFrom: "",
    deadlineTo: "",
  };

  it("returns sorted rows with live SLA status", () => {
    const rows = buildSlaRows(
      TICKETS,
      { ...base, slaStatus: "AT_RISK" },
      NOW,
    );
    expect(rows.map((row) => [row.ticket.id, row.liveStatus])).toEqual([
      [1, "AT_RISK"],
      [3, "AT_RISK"],
    ]);
  });

  it("returns only breached tickets sorted by earliest deadline", () => {
    expect(getBreachedTickets(TICKETS, NOW).map((item) => item.id)).toEqual([
      5, 6, 9, 4,
    ]);
  });

  it("exports SLA rows with active filters and no fabricated response deadline", () => {
    const filters: SlaFilters = {
      ...base,
      priority: "HIGH",
      assignedToId: "11",
      slaStatus: "AT_RISK",
      deadlineFrom: "2026-12-18",
      deadlineTo: "2026-12-19",
    };
    const rows = buildSlaRows(TICKETS, filters, NOW);
    expect(rows.map((row) => row.ticket.id)).toEqual([1]);
    const csv = buildSlaCsv(rows, filters, {
      priorityLabel: () => "High",
      agentLabel: () => "Grace Hopper",
      statusLabel: () => "At Risk",
    });
    expect(csv).toContain("Priority,High");
    expect(csv).toContain("Agent,Grace Hopper");
    expect(csv).toContain("SLA Status,At Risk");
    expect(csv).toContain("Deadline From,2026-12-18");
    expect(csv).toContain("Deadline To,2026-12-19");
    expect(csv).toContain(
      "TKT-1,Ticket 1,HIGH,Grace Hopper,,2026-12-18T23:30:00.000Z,AT_RISK",
    );
  });

  it("protects exported cells from formula injection", () => {
    const hostile = {
      ...TICKETS[0],
      id: 99,
      title: "=1+1",
    };
    const csv = buildSlaCsv(
      [{ ticket: hostile, liveStatus: "AT_RISK" }],
      base,
    );
    expect(csv).not.toContain(",=1+1");
    expect(csv).toContain("'=1+1");
  });
});

describe("sortSlaTickets", () => {
  it("orders breached first by earliest deadline, then at-risk and terminal states", () => {
    expect(sortSlaTickets(TICKETS, NOW).map((item) => item.id)).toEqual([
      5, 6, 9, 4, 1, 3, 2, 7, 8,
    ]);
  });
});
