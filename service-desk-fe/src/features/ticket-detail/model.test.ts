import { describe, expect, it } from "vitest";
import { TICKET_STATUSES, type TicketStatus } from "@/constants/ticket";
import type { TicketHistoryResponse } from "@/types/api";
import {
  buildMyRequestsBackHref,
  formatFileSize,
  getAssignmentInfo,
  getTicketActionAvailability,
  isCommentEdited,
  parseTicketId,
} from "./model";

function history(
  overrides: Partial<TicketHistoryResponse> & Pick<TicketHistoryResponse, "id" | "actionType">,
): TicketHistoryResponse {
  return {
    ticketId: 1,
    changedById: 99,
    changedByName: "Manager One",
    fieldName: null,
    oldValue: null,
    newValue: null,
    note: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

const EXPECTED: Record<
  TicketStatus,
  ReturnType<typeof getTicketActionAvailability>
> = {
  NEW: {
    canComment: true,
    canUpload: true,
    canReplyToAgent: false,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: false,
  },
  OPEN: {
    canComment: true,
    canUpload: true,
    canReplyToAgent: false,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: false,
  },
  IN_PROGRESS: {
    canComment: true,
    canUpload: true,
    canReplyToAgent: false,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: false,
  },
  WAITING_FOR_EMPLOYEE: {
    canComment: true,
    canUpload: true,
    canReplyToAgent: true,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: false,
  },
  RESOLVED: {
    canComment: true,
    canUpload: true,
    canReplyToAgent: false,
    canConfirmResolution: true,
    canReopen: true,
    canClose: true,
    canShowFeedback: true,
  },
  CLOSED: {
    canComment: false,
    canUpload: false,
    canReplyToAgent: false,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: true,
  },
  REOPENED: {
    canComment: true,
    canUpload: true,
    canReplyToAgent: false,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: false,
  },
  CANCELLED: {
    canComment: false,
    canUpload: false,
    canReplyToAgent: false,
    canConfirmResolution: false,
    canReopen: false,
    canClose: false,
    canShowFeedback: false,
  },
};

describe("getTicketActionAvailability", () => {
  it("maps every workflow status to the employee action matrix", () => {
    for (const status of TICKET_STATUSES) {
      expect(getTicketActionAvailability(status), status).toEqual(
        EXPECTED[status],
      );
    }
  });
});

describe("isCommentEdited", () => {
  it("is false for fresh comments within the timestamp tolerance", () => {
    expect(
      isCommentEdited({
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      }),
    ).toBe(false);
    expect(
      isCommentEdited({
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.500Z",
      }),
    ).toBe(false);
  });

  it("is true when updatedAt is meaningfully later than createdAt", () => {
    expect(
      isCommentEdited({
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:05:00.000Z",
      }),
    ).toBe(true);
  });

  it("is false when timestamps are missing or invalid", () => {
    expect(
      isCommentEdited({ createdAt: "bad-date", updatedAt: "also-bad" }),
    ).toBe(false);
  });
});

describe("getAssignmentInfo", () => {
  it("returns null when the ticket has no assignment history", () => {
    expect(getAssignmentInfo([])).toBeNull();
    expect(
      getAssignmentInfo([
        history({ id: 1, actionType: "CREATED" }),
        history({ id: 2, actionType: "STATUS_CHANGED" }),
      ]),
    ).toBeNull();
  });

  it("uses the latest assignment or reassignment entry", () => {
    expect(
      getAssignmentInfo([
        history({
          id: 1,
          actionType: "ASSIGNED",
          changedByName: "Manager One",
          newValue: "Grace Hopper",
          createdAt: "2026-12-10T11:00:00.000Z",
        }),
        history({
          id: 2,
          actionType: "REASSIGNED",
          changedByName: "Manager Two",
          newValue: "Alan Turing",
          createdAt: "2026-12-11T09:00:00.000Z",
        }),
      ]),
    ).toEqual({
      agentName: "Alan Turing",
      assignedByName: "Manager Two",
      assignedAt: "2026-12-11T09:00:00.000Z",
    });
  });
});

describe("buildMyRequestsBackHref", () => {
  it("removes ticket and action while preserving list filters, pagination and sorting", () => {
    expect(
      buildMyRequestsBackHref(
        "?status=OPEN&page=2&ticket=11&action=comment&sortBy=priority&direction=ASC",
      ),
    ).toBe(
      "/employee/my-requests?status=OPEN&page=2&sortBy=priority&direction=ASC",
    );
  });

  it("returns the clean list URL when no list params remain", () => {
    expect(buildMyRequestsBackHref("?ticket=11&action=history")).toBe(
      "/employee/my-requests",
    );
    expect(buildMyRequestsBackHref("")).toBe("/employee/my-requests");
  });
});

describe("parseTicketId", () => {
  it("parses positive integer ticket ids from the query string", () => {
    expect(parseTicketId("ticket=11&action=comment")).toBe(11);
    expect(parseTicketId("?ticket=7")).toBe(7);
  });

  it("rejects missing, zero, negative or non-numeric ids", () => {
    expect(parseTicketId("")).toBeNull();
    expect(parseTicketId("ticket=0")).toBeNull();
    expect(parseTicketId("ticket=-4")).toBeNull();
    expect(parseTicketId("ticket=abc")).toBeNull();
    expect(parseTicketId("ticket=1.5")).toBeNull();
  });
});

describe("formatFileSize", () => {
  it("formats bytes, kilobytes and megabytes for attachment rows", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(1_572_864)).toBe("1.5 MB");
  });
});

