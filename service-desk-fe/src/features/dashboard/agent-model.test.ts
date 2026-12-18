import { describe, expect, it } from "vitest";
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from "@/constants/ticket";
import type {
  NotificationResponse,
  TicketResponse,
} from "@/types/api";
import {
  buildAgentAlerts,
  buildResolutionTrend,
  countTicketsByAgentPriority,
  countTicketsByAgentStatus,
  formatTimeRemaining,
  getPendingAgentTasks,
  isResolvedToday,
  sortPendingByUrgency,
} from "./agent-model";

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Ticket ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    createdById: 1,
    createdByName: "Employee",
    assignedToId: 11,
    assignedToName: "Agent",
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const NOW = new Date("2026-12-18T12:00:00.000Z");

describe("countTicketsByAgentStatus", () => {
  it("counts every ticket status including zeros", () => {
    const counts = countTicketsByAgentStatus([
      ticket(1, { status: "NEW" }),
      ticket(2, { status: "NEW" }),
      ticket(3, { status: "REOPENED" }),
    ]);

    for (const status of TICKET_STATUSES) {
      expect(counts[status], status).toEqual(
        status === "NEW" ? 2 : status === "REOPENED" ? 1 : 0,
      );
    }
  });

  it("covers the full status list", () => {
    expect(Object.keys(countTicketsByAgentStatus([])).sort()).toEqual(
      [...TICKET_STATUSES].sort(),
    );
  });
});

describe("countTicketsByAgentPriority", () => {
  it("counts every priority including zeros", () => {
    const counts = countTicketsByAgentPriority([
      ticket(1, { priority: "CRITICAL" }),
      ticket(2, { priority: "LOW" }),
      ticket(3, { priority: "LOW" }),
    ]);

    for (const priority of TICKET_PRIORITIES) {
      expect(counts[priority], priority).toEqual(
        priority === "CRITICAL" ? 1 : priority === "LOW" ? 2 : 0,
      );
    }
  });
});

describe("isResolvedToday", () => {
  it("is true only when resolvedAt falls on the current local day", () => {
    expect(
      isResolvedToday(
        ticket(1, { resolvedAt: "2026-12-18T00:30:00.000Z" }),
        NOW,
      ),
    ).toBe(true);
    expect(
      isResolvedToday(
        ticket(2, { resolvedAt: "2026-12-17T23:59:00.000Z" }),
        NOW,
      ),
    ).toBe(false);
    expect(isResolvedToday(ticket(3, { resolvedAt: null }), NOW)).toBe(false);
  });
});

describe("buildResolutionTrend", () => {
  it("returns one bucket per day for the last seven days, oldest first", () => {
    const trend = buildResolutionTrend([], NOW);

    expect(trend).toHaveLength(7);
    expect(trend.map((bucket) => bucket.key)).toEqual([
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ]);
    expect(trend.every((bucket) => bucket.count === 0)).toBe(true);
    expect(trend[6].label).toBe("Dec 18");
  });

  it("counts resolutions into their day bucket and ignores older ones", () => {
    const trend = buildResolutionTrend(
      [
        ticket(1, { resolvedAt: "2026-12-18T06:00:00.000Z" }),
        ticket(2, { resolvedAt: "2026-12-18T22:00:00.000Z" }),
        ticket(3, { resolvedAt: "2026-12-15T09:00:00.000Z" }),
        ticket(4, { resolvedAt: "2026-12-11T09:00:00.000Z" }),
        ticket(5, { resolvedAt: null }),
      ],
      NOW,
    );

    const byKey = Object.fromEntries(
      trend.map((bucket) => [bucket.key, bucket.count]),
    );
    expect(byKey["2026-12-18"]).toBe(2);
    expect(byKey["2026-12-15"]).toBe(1);
    expect(byKey["2026-12-12"]).toBe(0);
  });
});

describe("pending task ordering", () => {
  it("keeps only active tickets", () => {
    const pending = getPendingAgentTasks(
      [
        ticket(1, { status: "NEW" }),
        ticket(2, { status: "RESOLVED" }),
        ticket(3, { status: "CLOSED" }),
        ticket(4, { status: "CANCELLED" }),
        ticket(5, { status: "WAITING_FOR_EMPLOYEE" }),
      ],
      NOW,
    );

    expect(pending.map((item) => item.id)).toEqual([1, 5]);
  });

  it("sorts breached SLA first regardless of due date", () => {
    const sorted = sortPendingByUrgency(
      [
        ticket(1, {
          slaDueAt: "2026-12-20T10:00:00.000Z",
          slaStatus: "ON_TRACK",
        }),
        ticket(2, {
          slaDueAt: "2026-12-19T10:00:00.000Z",
          slaStatus: "BREACHED",
        }),
      ],
      NOW,
    );

    expect(sorted.map((item) => item.id)).toEqual([2, 1]);
  });

  it("orders dated tickets by earliest deadline, then priority, then number", () => {
    const sorted = sortPendingByUrgency(
      [
        ticket(1, {
          slaDueAt: "2026-12-18T18:00:00.000Z",
          slaStatus: "ON_TRACK",
          priority: "LOW",
        }),
        ticket(2, {
          slaDueAt: "2026-12-18T14:00:00.000Z",
          slaStatus: "AT_RISK",
          priority: "CRITICAL",
        }),
        ticket(3, { slaStatus: null, priority: "HIGH" }),
        ticket(4, {
          slaDueAt: "2026-12-18T14:00:00.000Z",
          slaStatus: "AT_RISK",
          priority: "LOW",
        }),
      ],
      NOW,
    );

    // 2 and 4 share the earliest deadline; CRITICAL outranks LOW.
    expect(sorted.map((item) => item.id)).toEqual([2, 4, 1, 3]);
  });

  it("places undated tickets after dated ones without mutating the input", () => {
    const input = [
      ticket(1, { slaStatus: null }),
      ticket(2, { slaDueAt: "2026-12-19T10:00:00.000Z", slaStatus: "ON_TRACK" }),
    ];
    const sorted = sortPendingByUrgency(input, NOW);

    expect(sorted.map((item) => item.id)).toEqual([2, 1]);
    expect(input.map((item) => item.id)).toEqual([1, 2]);
  });
});

describe("formatTimeRemaining", () => {
  it("formats future deadlines as time left", () => {
    expect(
      formatTimeRemaining("2026-12-18T15:20:00.000Z", NOW),
    ).toBe("3h 20m left");
    expect(formatTimeRemaining("2026-12-18T12:45:00.000Z", NOW)).toBe(
      "45m left",
    );
    expect(formatTimeRemaining("2026-12-18T12:00:30.000Z", NOW)).toBe(
      "Due now",
    );
  });

  it("formats past deadlines as overdue without negative timers", () => {
    expect(
      formatTimeRemaining("2026-12-18T10:55:00.000Z", NOW),
    ).toBe("Overdue by 1h 5m");
    expect(formatTimeRemaining("2026-12-18T11:59:30.000Z", NOW)).toBe(
      "Overdue now",
    );
  });

  it("returns null when there is no deadline", () => {
    expect(formatTimeRemaining(null, NOW)).toBeNull();
  });
});

describe("buildAgentAlerts", () => {
  function notification(
    overrides: Partial<NotificationResponse> = {},
  ): NotificationResponse {
    return {
      id: 1,
      userId: 11,
      ticketId: 21,
      ticketNumber: "SD-1021",
      title: "New Comment: SD-1021",
      message: "Employee commented on \"VPN issue\"",
      type: "COMMENT_ADDED",
      isRead: false,
      createdAt: "2026-12-18T11:00:00.000Z",
      ...overrides,
    };
  }

  it("builds ticket alerts for critical, breached, at-risk and reopened tickets", () => {
    const alerts = buildAgentAlerts(
      [
        ticket(1, { priority: "CRITICAL" }),
        ticket(2, { slaStatus: "BREACHED" }),
        ticket(3, { slaStatus: "AT_RISK" }),
        ticket(4, { status: "REOPENED" }),
        ticket(5, { priority: "CRITICAL", status: "RESOLVED" }),
        // Past deadline but not yet flagged by the backend.
        ticket(7, { slaDueAt: "2026-12-18T11:00:00.000Z" }),
        // Approaching deadline within two hours.
        ticket(8, {
          slaDueAt: "2026-12-18T13:00:00.000Z",
          slaStatus: "ON_TRACK",
        }),
      ],
      [],
      NOW,
    );

    expect(alerts.map((alert) => alert.kind)).toEqual([
      "critical",
      "sla-breached",
      "sla-breached",
      "sla-at-risk",
      "sla-at-risk",
      "reopened",
    ]);
    expect(alerts.map((alert) => alert.ticketId)).toEqual([
      1, 2, 7, 3, 8, 4,
    ]);
    expect(alerts[0]).toMatchObject({
      ticketId: 1,
      ticketNumber: "SD-1001",
      href: "/agent/my-tickets?ticket=1",
    });
  });

  it("adds unread public comment notifications as new-reply alerts", () => {
    const alerts = buildAgentAlerts(
      [],
      [
        notification(),
        notification({ id: 2, isRead: true }),
        notification({ id: 3, title: "New Internal Note: SD-1021" }),
        notification({ id: 4, type: "STATUS_CHANGED", title: "Status changed" }),
      ],
      NOW,
    );

    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      kind: "new-reply",
      ticketId: 21,
      href: "/agent/my-tickets?ticket=21",
    });
  });

  it("returns an empty list when nothing needs attention", () => {
    expect(buildAgentAlerts([], [], NOW)).toEqual([]);
  });
});
