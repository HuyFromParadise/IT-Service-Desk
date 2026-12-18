import { describe, expect, it } from "vitest";
import type { TicketHistoryResponse, TicketResponse } from "@/types/api";
import {
  buildAgentBackHref,
  buildResolutionNote,
  canDeleteAttachment,
  deriveAssignmentInfo,
  describeHistoryEntry,
  getAgentActionAvailability,
  getSlaInfo,
} from "./detail-model";
import type { TicketStatus } from "@/types/api";

function ticket(
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id: 12,
    ticketNumber: "SD-1012",
    title: "VPN drops",
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "IN_PROGRESS",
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

describe("buildAgentBackHref", () => {
  it("drops the ticket param while preserving list state", () => {
    expect(
      buildAgentBackHref("?status=OPEN&ticket=12&page=2&sortBy=priority"),
    ).toBe("/agent/my-tickets?status=OPEN&page=2&sortBy=priority");
  });

  it("returns the bare list URL when nothing else remains", () => {
    expect(buildAgentBackHref("?ticket=12")).toBe("/agent/my-tickets");
    expect(buildAgentBackHref("")).toBe("/agent/my-tickets");
  });
});

describe("getSlaInfo", () => {
  it("reports breach copy and an overdue label, never a negative timer", () => {
    const info = getSlaInfo(
      ticket({
        slaDueAt: "2026-12-18T09:55:00.000Z",
        slaStatus: "BREACHED",
      }),
      NOW,
    );

    expect(info.hasDeadline).toBe(true);
    expect(info.isBreached).toBe(true);
    expect(info.breachMessage).toBe(
      "This ticket has exceeded its resolution deadline.",
    );
    expect(info.remainingLabel).toBe("Overdue by 2h 5m");
    expect(info.remainingLabel).not.toMatch(/-/);
  });

  it("treats a past deadline as breached even when the status is stale", () => {
    const info = getSlaInfo(
      ticket({
        slaDueAt: "2026-12-18T11:00:00.000Z",
        slaStatus: "ON_TRACK",
      }),
      NOW,
    );

    expect(info.isBreached).toBe(true);
    expect(info.breachMessage).toBe(
      "This ticket has exceeded its resolution deadline.",
    );
  });

  it("flags approaching deadlines within two hours", () => {
    const info = getSlaInfo(
      ticket({
        slaDueAt: "2026-12-18T13:30:00.000Z",
        slaStatus: "ON_TRACK",
      }),
      NOW,
    );

    expect(info.isApproaching).toBe(true);
    expect(info.approachingMessage).toBe(
      "The resolution deadline is approaching.",
    );
    expect(info.remainingLabel).toBe("1h 30m left");
    expect(info.breachMessage).toBeNull();
  });

  it("shows plain remaining time for comfortable deadlines", () => {
    const info = getSlaInfo(
      ticket({
        slaDueAt: "2026-12-20T10:00:00.000Z",
        slaStatus: "ON_TRACK",
      }),
      NOW,
    );

    expect(info.isBreached).toBe(false);
    expect(info.isApproaching).toBe(false);
    expect(info.remainingLabel).toBe("46h left");
  });

  it("handles tickets without an SLA deadline", () => {
    const info = getSlaInfo(ticket(), NOW);

    expect(info.hasDeadline).toBe(false);
    expect(info.deadlineLabel).toBe("—");
    expect(info.remainingLabel).toBeNull();
    expect(info.breachMessage).toBeNull();
    expect(info.approachingMessage).toBeNull();
  });
});

describe("deriveAssignmentInfo", () => {
  function history(
    overrides: Partial<TicketHistoryResponse> &
      Pick<TicketHistoryResponse, "id" | "actionType">,
  ): TicketHistoryResponse {
    return {
      ticketId: 12,
      changedById: 3,
      changedByName: "Manager One",
      fieldName: "assignedTo",
      oldValue: null,
      newValue: "Grace Hopper",
      note: null,
      createdAt: "2026-12-17T11:00:00.000Z",
      ...overrides,
    };
  }

  it("returns null when nothing was ever assigned", () => {
    expect(
      deriveAssignmentInfo([
        history({ id: 1, actionType: "CREATED" }),
      ]),
    ).toBeNull();
    expect(deriveAssignmentInfo([])).toBeNull();
  });

  it("uses the latest assignment entry with actor, date and note", () => {
    const info = deriveAssignmentInfo([
      history({
        id: 1,
        actionType: "ASSIGNED",
        newValue: "Grace Hopper",
        createdAt: "2026-12-17T11:00:00.000Z",
      }),
      history({
        id: 2,
        actionType: "REASSIGNED",
        changedByName: "Manager Two",
        newValue: "Alan Turing",
        note: "Balancing workload",
        createdAt: "2026-12-18T08:00:00.000Z",
      }),
    ]);

    expect(info).toEqual({
      agentName: "Alan Turing",
      assignedByName: "Manager Two",
      assignedAt: "2026-12-18T08:00:00.000Z",
      note: "Balancing workload",
    });
  });

  it("clears the assignment when the latest entry unassigns", () => {
    expect(
      deriveAssignmentInfo([
        history({ id: 1, actionType: "ASSIGNED" }),
        history({ id: 2, actionType: "UNASSIGNED", newValue: null }),
      ]),
    ).toBeNull();
  });
});

describe("canDeleteAttachment", () => {
  it("allows only the uploader while the ticket is active", () => {
    expect(canDeleteAttachment(11, 11, "IN_PROGRESS")).toBe(true);
    expect(canDeleteAttachment(11, 12, "IN_PROGRESS")).toBe(false);
    expect(canDeleteAttachment(11, null, "IN_PROGRESS")).toBe(false);
  });

  it("blocks deletes on terminal tickets", () => {
    expect(canDeleteAttachment(11, 11, "CLOSED")).toBe(false);
    expect(canDeleteAttachment(11, 11, "CANCELLED")).toBe(false);
  });
});

describe("getAgentActionAvailability", () => {
  const matrix: Array<{
    status: TicketStatus;
    targets: TicketStatus[];
    start: boolean;
    resume: boolean;
    requestInfo: boolean;
    resolve: boolean;
    comment: boolean;
  }> = [
    {
      status: "NEW",
      targets: [],
      start: false,
      resume: false,
      requestInfo: false,
      resolve: false,
      comment: true,
    },
    {
      status: "OPEN",
      targets: ["IN_PROGRESS"],
      start: true,
      resume: false,
      requestInfo: false,
      resolve: false,
      comment: true,
    },
    {
      status: "IN_PROGRESS",
      targets: ["WAITING_FOR_EMPLOYEE", "RESOLVED"],
      start: false,
      resume: false,
      requestInfo: true,
      resolve: true,
      comment: true,
    },
    {
      status: "WAITING_FOR_EMPLOYEE",
      targets: ["IN_PROGRESS"],
      start: false,
      resume: true,
      requestInfo: false,
      resolve: false,
      comment: true,
    },
    {
      status: "RESOLVED",
      targets: [],
      start: false,
      resume: false,
      requestInfo: false,
      resolve: false,
      comment: true,
    },
    {
      status: "REOPENED",
      targets: ["IN_PROGRESS"],
      start: false,
      resume: true,
      requestInfo: false,
      resolve: false,
      comment: true,
    },
    {
      status: "CLOSED",
      targets: [],
      start: false,
      resume: false,
      requestInfo: false,
      resolve: false,
      comment: false,
    },
    {
      status: "CANCELLED",
      targets: [],
      start: false,
      resume: false,
      requestInfo: false,
      resolve: false,
      comment: false,
    },
  ];

  it.each(matrix)(
    "mirrors the backend agent permissions for $status",
    ({ status, targets, start, resume, requestInfo, resolve, comment }) => {
      const availability = getAgentActionAvailability(status);

      expect(availability.statusTargets).toEqual(targets);
      expect(availability.canStartWorking).toBe(start);
      expect(availability.canContinueWorking).toBe(resume);
      expect(availability.canRequestInfo).toBe(requestInfo);
      expect(availability.canResolve).toBe(resolve);
      expect(availability.canComment).toBe(comment);
      expect(availability.canUpload).toBe(comment);
    },
  );
});

describe("buildResolutionNote", () => {
  it("blocks an empty or whitespace-only summary", () => {
    expect(buildResolutionNote({ summary: "" })).toBeNull();
    expect(buildResolutionNote({ summary: "   " })).toBeNull();
    expect(buildResolutionNote({ summary: "\n\t" })).toBeNull();
  });

  it("formats summary, details and optional root cause", () => {
    expect(
      buildResolutionNote({
        summary: "  Reconnected VPN client  ",
        details: "Reset the adapter and reissued the profile.",
        rootCause: "Stale network profile",
      }),
    ).toBe(
      "Resolution Summary: Reconnected VPN client\n\nResolution Details: Reset the adapter and reissued the profile.\n\nRoot Cause: Stale network profile",
    );

    expect(
      buildResolutionNote({
        summary: "Reconnected VPN client",
        details: "  ",
        rootCause: "",
      }),
    ).toBe("Resolution Summary: Reconnected VPN client");
  });
});

describe("describeHistoryEntry", () => {
  function entry(
    overrides: Partial<TicketHistoryResponse>,
  ): TicketHistoryResponse {
    return {
      id: 1,
      ticketId: 12,
      changedById: 11,
      changedByName: "Grace Hopper",
      actionType: "CREATED",
      fieldName: null,
      oldValue: null,
      newValue: null,
      note: null,
      createdAt: "2026-12-17T10:00:00.000Z",
      ...overrides,
    };
  }

  it("describes lifecycle actions in plain language", () => {
    expect(describeHistoryEntry(entry({ actionType: "CREATED" }))).toEqual({
      label: "Ticket created",
      detail: null,
      category: "created",
    });
    expect(
      describeHistoryEntry(
        entry({
          actionType: "STATUS_CHANGED",
          oldValue: "OPEN",
          newValue: "IN_PROGRESS",
        }),
      ),
    ).toEqual({
      label: "Status changed",
      detail: "Open to In Progress",
      category: "status",
    });
    expect(
      describeHistoryEntry(entry({ actionType: "RESOLVED" })),
    ).toEqual({ label: "Ticket resolved", detail: null, category: "resolved" });
    expect(describeHistoryEntry(entry({ actionType: "REOPENED" }))).toEqual({
      label: "Ticket reopened",
      detail: null,
      category: "reopened",
    });
  });

  it("describes assignments, priority, comments and attachments", () => {
    expect(
      describeHistoryEntry(
        entry({ actionType: "ASSIGNED", newValue: "Grace Hopper" }),
      ),
    ).toEqual({
      label: "Agent assigned",
      detail: "Grace Hopper",
      category: "assigned",
    });
    expect(
      describeHistoryEntry(
        entry({
          actionType: "PRIORITY_CHANGED",
          oldValue: "HIGH",
          newValue: "CRITICAL",
        }),
      ),
    ).toEqual({
      label: "Priority changed",
      detail: "High to Critical",
      category: "priority",
    });
    expect(
      describeHistoryEntry(
        entry({ actionType: "COMMENT_ADDED", newValue: "PUBLIC_COMMENT" }),
      ),
    ).toEqual({
      label: "Comment added",
      detail: "Public reply",
      category: "comment",
    });
    expect(
      describeHistoryEntry(
        entry({ actionType: "COMMENT_ADDED", newValue: "INTERNAL_NOTE" }),
      ),
    ).toEqual({
      label: "Comment added",
      detail: "Internal note",
      category: "comment",
    });
    expect(
      describeHistoryEntry(
        entry({ actionType: "ATTACHMENT_UPLOADED", newValue: "vpn.log" }),
      ),
    ).toEqual({
      label: "Attachment uploaded",
      detail: "vpn.log",
      category: "attachment",
    });
    expect(
      describeHistoryEntry(
        entry({ actionType: "ATTACHMENT_DELETED", oldValue: "vpn.log" }),
      ),
    ).toEqual({
      label: "Attachment deleted",
      detail: "vpn.log",
      category: "attachment",
    });
  });
});
