import { describe, expect, it } from "vitest";
import type { RecentActivityDto } from "@/types/api";
import { describeActivity } from "./activity";

const BASE: RecentActivityDto = {
  historyId: 10,
  ticketId: 42,
  ticketNumber: "SD-1042",
  ticketTitle: "VPN disconnects",
  actionType: "COMMENT_ADDED",
  fieldName: null,
  oldValue: null,
  newValue: null,
  changedByName: "Grace Hopper",
  createdAt: "2026-12-18T10:00:00.000Z",
};

function activity(
  overrides: Partial<RecentActivityDto>,
): RecentActivityDto {
  return { ...BASE, ...overrides };
}

describe("describeActivity", () => {
  it("describes new comments", () => {
    expect(describeActivity(BASE)).toEqual({
      label: "New comment",
      detail: "Grace Hopper commented on SD-1042.",
    });
  });

  it("describes status changes with human labels", () => {
    expect(
      describeActivity(
        activity({
          actionType: "STATUS_CHANGED",
          oldValue: "OPEN",
          newValue: "IN_PROGRESS",
        }),
      ),
    ).toEqual({
      label: "Status changed",
      detail: "SD-1042 moved from Open to In Progress.",
    });
  });

  it("describes agent assignments", () => {
    expect(
      describeActivity(
        activity({
          actionType: "ASSIGNED",
          fieldName: "assignedTo",
          newValue: "Ada Lovelace",
          changedByName: "Manager",
        }),
      ),
    ).toEqual({
      label: "Agent assignment",
      detail: "Manager assigned SD-1042 to Ada Lovelace.",
    });

    expect(
      describeActivity(
        activity({
          actionType: "REASSIGNED",
          newValue: "Alan Turing",
          changedByName: "Manager",
        }),
      ).detail,
    ).toBe("Manager reassigned SD-1042 to Alan Turing.");

    expect(
      describeActivity(
        activity({
          actionType: "UNASSIGNED",
          changedByName: "Manager",
        }),
      ),
    ).toEqual({
      label: "Agent assignment",
      detail: "Manager unassigned SD-1042.",
    });
  });

  it("describes resolution updates", () => {
    expect(
      describeActivity(
        activity({
          actionType: "RESOLVED",
          changedByName: "Ada Lovelace",
        }),
      ),
    ).toEqual({
      label: "Resolution update",
      detail: "Ada Lovelace marked SD-1042 as resolved.",
    });

    expect(
      describeActivity(
        activity({
          actionType: "CLOSED",
          changedByName: "Ada Lovelace",
        }),
      ),
    ).toEqual({
      label: "Resolution update",
      detail: "Ada Lovelace closed SD-1042.",
    });
  });

  it("describes priority changes, creation and ticket reopening", () => {
    expect(
      describeActivity(
        activity({
          actionType: "PRIORITY_CHANGED",
          oldValue: "MEDIUM",
          newValue: "CRITICAL",
        }),
      ),
    ).toEqual({
      label: "Priority changed",
      detail: "SD-1042 priority changed from Medium to Critical.",
    });

    expect(
      describeActivity(
        activity({
          actionType: "CREATED",
          changedByName: "Ada Lovelace",
        }),
      ),
    ).toEqual({
      label: "Ticket created",
      detail: "Ada Lovelace created SD-1042.",
    });

    expect(
      describeActivity(
        activity({
          actionType: "REOPENED",
          changedByName: "Ada Lovelace",
        }),
      ),
    ).toEqual({
      label: "Ticket reopened",
      detail: "Ada Lovelace reopened SD-1042.",
    });
  });

  it("falls back to a humanized action label and neutral actor", () => {
    expect(
      describeActivity(
        activity({
          actionType: "ATTACHMENT_UPLOADED",
          changedByName: null,
        }),
      ),
    ).toEqual({
      label: "Attachment uploaded",
      detail: "Someone updated SD-1042.",
    });
  });
});
