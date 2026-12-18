import { describe, expect, it } from "vitest";
import type { TicketHistoryResponse, TicketResponse } from "@/types/api";
import { buildTicketProgress, type ProgressStep } from "./progress";

function makeTicket(
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id: 1,
    ticketNumber: "SD-1001",
    title: "VPN disconnects",
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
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

function entry(
  id: number,
  actionType: TicketHistoryResponse["actionType"],
  overrides: Partial<TicketHistoryResponse> = {},
): TicketHistoryResponse {
  return {
    id,
    ticketId: 1,
    changedById: 7,
    changedByName: "Ada Lovelace",
    actionType,
    fieldName: null,
    oldValue: null,
    newValue: null,
    note: null,
    createdAt: `2026-12-10T1${id}:00:00.000Z`,
    ...overrides,
  };
}

const STATUS = (
  id: number,
  newValue: string,
  createdAt: string,
): TicketHistoryResponse =>
  entry(id, "STATUS_CHANGED", {
    fieldName: "status",
    newValue,
    createdAt,
  });

function stepMap(steps: ProgressStep[]) {
  return Object.fromEntries(
    steps.map((step) => [step.id, { state: step.state, timestamp: step.timestamp }]),
  );
}

describe("buildTicketProgress", () => {
  it("shows submitted complete and assignment pending for a fresh unassigned ticket", () => {
    const steps = buildTicketProgress(
      makeTicket(),
      [entry(1, "CREATED", { createdAt: "2026-12-10T10:00:00.000Z" })],
    );

    expect(steps.map((step) => step.id)).toEqual([
      "submitted",
      "assigned",
      "working",
      "resolved",
      "closed",
    ]);
    expect(stepMap(steps)).toEqual({
      submitted: { state: "done", timestamp: "2026-12-10T10:00:00.000Z" },
      assigned: { state: "current", timestamp: null },
      working: { state: "pending", timestamp: null },
      resolved: { state: "pending", timestamp: null },
      closed: { state: "pending", timestamp: null },
    });
  });

  it("marks assignment done from history and leaves working pending for an open assigned ticket", () => {
    const steps = buildTicketProgress(
      makeTicket({
        status: "OPEN",
        assignedToId: 11,
        assignedToName: "Grace Hopper",
      }),
      [
        entry(1, "CREATED"),
        entry(2, "ASSIGNED", {
          newValue: "Grace Hopper",
          createdAt: "2026-12-10T11:00:00.000Z",
        }),
      ],
    );

    expect(stepMap(steps)).toMatchObject({
      submitted: { state: "done" },
      assigned: { state: "done", timestamp: "2026-12-10T11:00:00.000Z" },
      working: { state: "pending" },
      resolved: { state: "pending" },
      closed: { state: "pending" },
    });
  });

  it("marks agent working current while in progress", () => {
    const steps = buildTicketProgress(
      makeTicket({
        status: "IN_PROGRESS",
        assignedToId: 11,
        assignedToName: "Grace Hopper",
      }),
      [
        entry(1, "CREATED", { createdAt: "2026-12-10T10:00:00.000Z" }),
        entry(2, "ASSIGNED", {
          newValue: "Grace Hopper",
          createdAt: "2026-12-10T11:00:00.000Z",
        }),
        STATUS(3, "IN_PROGRESS", "2026-12-10T12:00:00.000Z"),
      ],
    );

    expect(steps.map((step) => step.id)).not.toContain("waiting");
    expect(stepMap(steps)).toMatchObject({
      submitted: { state: "done" },
      assigned: { state: "done", timestamp: "2026-12-10T11:00:00.000Z" },
      working: { state: "current", timestamp: "2026-12-10T12:00:00.000Z" },
      resolved: { state: "pending" },
      closed: { state: "pending" },
    });
  });

  it("adds the waiting step when the employee's input was requested and marks it current", () => {
    const steps = buildTicketProgress(
      makeTicket({
        status: "WAITING_FOR_EMPLOYEE",
        assignedToId: 11,
        assignedToName: "Grace Hopper",
      }),
      [
        entry(1, "CREATED"),
        entry(2, "ASSIGNED", { newValue: "Grace Hopper" }),
        STATUS(3, "IN_PROGRESS", "2026-12-10T12:00:00.000Z"),
        STATUS(4, "WAITING_FOR_EMPLOYEE", "2026-12-10T13:00:00.000Z"),
      ],
    );

    expect(steps.map((step) => step.label)).toEqual([
      "Request Submitted",
      "Request Assigned",
      "Agent Working",
      "Waiting for Employee",
      "Resolved",
      "Closed",
    ]);
    expect(stepMap(steps)).toMatchObject({
      working: { state: "done", timestamp: "2026-12-10T12:00:00.000Z" },
      waiting: { state: "current", timestamp: "2026-12-10T13:00:00.000Z" },
      resolved: { state: "pending" },
    });
  });

  it("shows past waiting done, resolution done and closing current for resolved tickets", () => {
    const steps = buildTicketProgress(
      makeTicket({
        status: "RESOLVED",
        assignedToId: 11,
        assignedToName: "Grace Hopper",
        resolvedAt: "2026-12-11T09:00:00.000Z",
      }),
      [
        entry(1, "CREATED"),
        entry(2, "ASSIGNED", { newValue: "Grace Hopper" }),
        STATUS(3, "IN_PROGRESS", "2026-12-10T12:00:00.000Z"),
        STATUS(4, "WAITING_FOR_EMPLOYEE", "2026-12-10T13:00:00.000Z"),
        STATUS(5, "IN_PROGRESS", "2026-12-10T14:00:00.000Z"),
        entry(6, "RESOLVED", {
          newValue: "RESOLVED",
          createdAt: "2026-12-11T09:00:00.000Z",
        }),
      ],
    );

    expect(stepMap(steps)).toMatchObject({
      submitted: { state: "done" },
      assigned: { state: "done" },
      working: { state: "done" },
      waiting: { state: "done", timestamp: "2026-12-10T13:00:00.000Z" },
      resolved: { state: "done", timestamp: "2026-12-11T09:00:00.000Z" },
      closed: { state: "current", timestamp: null },
    });
  });

  it("marks every applicable step done for a closed ticket", () => {
    const steps = buildTicketProgress(
      makeTicket({
        status: "CLOSED",
        assignedToId: 11,
        assignedToName: "Grace Hopper",
        resolvedAt: "2026-12-11T09:00:00.000Z",
        closedAt: "2026-12-12T09:00:00.000Z",
      }),
      [
        entry(1, "CREATED"),
        entry(2, "ASSIGNED", { newValue: "Grace Hopper" }),
        STATUS(3, "IN_PROGRESS", "2026-12-10T12:00:00.000Z"),
        entry(4, "RESOLVED", {
          newValue: "RESOLVED",
          createdAt: "2026-12-11T09:00:00.000Z",
        }),
        entry(5, "CLOSED", {
          newValue: "CLOSED",
          createdAt: "2026-12-12T09:00:00.000Z",
        }),
      ],
    );

    expect(steps.every((step) => step.state === "done")).toBe(true);
    expect(steps.find((step) => step.id === "closed")?.timestamp).toBe(
      "2026-12-12T09:00:00.000Z",
    );
  });

  it("resumes at working and reopens resolution for reopened tickets", () => {
    const steps = buildTicketProgress(
      makeTicket({
        status: "REOPENED",
        assignedToId: 11,
        assignedToName: "Grace Hopper",
        resolvedAt: "2026-12-11T09:00:00.000Z",
      }),
      [
        entry(1, "CREATED"),
        entry(2, "ASSIGNED", { newValue: "Grace Hopper" }),
        STATUS(3, "IN_PROGRESS", "2026-12-10T12:00:00.000Z"),
        entry(4, "RESOLVED", {
          newValue: "RESOLVED",
          createdAt: "2026-12-11T09:00:00.000Z",
        }),
        entry(5, "REOPENED", {
          newValue: "REOPENED",
          createdAt: "2026-12-12T09:00:00.000Z",
        }),
      ],
    );

    expect(stepMap(steps)).toMatchObject({
      submitted: { state: "done" },
      assigned: { state: "done" },
      working: { state: "current" },
      resolved: { state: "pending" },
      closed: { state: "pending" },
    });
  });
});
