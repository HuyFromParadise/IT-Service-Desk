import type { TicketHistoryResponse, TicketResponse } from "@/types/api";

export type ProgressStepId =
  | "submitted"
  | "assigned"
  | "working"
  | "waiting"
  | "resolved"
  | "closed";

export type ProgressStepState = "done" | "current" | "pending";

export interface ProgressStep {
  id: ProgressStepId;
  label: string;
  state: ProgressStepState;
  timestamp: string | null;
}

function firstHistoryTime(
  history: readonly TicketHistoryResponse[],
  predicate: (entry: TicketHistoryResponse) => boolean,
): string | null {
  let earliest: string | null = null;
  let earliestTime = Number.POSITIVE_INFINITY;

  for (const entry of history) {
    if (!predicate(entry)) continue;
    const time = Date.parse(entry.createdAt);
    if (Number.isNaN(time)) continue;
    if (time < earliestTime) {
      earliestTime = time;
      earliest = entry.createdAt;
    }
  }

  return earliest;
}

const isStatus = (entry: TicketHistoryResponse, status: string): boolean =>
  (entry.actionType === "STATUS_CHANGED" && entry.newValue === status) ||
  entry.actionType === status;

/**
 * Derives the six-step employee timeline from the ticket's current state and
 * its history. The "Waiting for Employee" step only appears when the ticket
 * has actually entered that state; history supplies the completion dates.
 */
export function buildTicketProgress(
  ticket: TicketResponse,
  history: readonly TicketHistoryResponse[],
): ProgressStep[] {
  const status = ticket.status;
  const reopened = status === "REOPENED";

  const submittedTime = ticket.createdAt ?? null;

  const assignedHistory = history.filter(
    (entry) =>
      entry.actionType === "ASSIGNED" || entry.actionType === "REASSIGNED",
  );
  const assignedEvidence =
    ticket.assignedToId !== null || assignedHistory.length > 0;
  const assignedTime =
    firstHistoryTime(
      history,
      (entry) =>
        entry.actionType === "ASSIGNED" || entry.actionType === "REASSIGNED",
    ) ?? null;

  const workingTime = firstHistoryTime(history, (entry) =>
    isStatus(entry, "IN_PROGRESS"),
  );
  const workingEvidence =
    workingTime !== null ||
    status === "WAITING_FOR_EMPLOYEE" ||
    status === "RESOLVED" ||
    status === "CLOSED" ||
    status === "REOPENED" ||
    ticket.resolvedAt !== null;

  const waitingTime =
    firstHistoryTime(history, (entry) => isStatus(entry, "WAITING_FOR_EMPLOYEE")) ??
    null;
  const waitingApplicable =
    status === "WAITING_FOR_EMPLOYEE" || waitingTime !== null;

  const resolvedHistoryTime = firstHistoryTime(history, (entry) =>
    isStatus(entry, "RESOLVED"),
  );
  const resolvedEvidence =
    !reopened &&
    (status === "RESOLVED" ||
      status === "CLOSED" ||
      ticket.resolvedAt !== null ||
      resolvedHistoryTime !== null);
  const resolvedTime = ticket.resolvedAt ?? resolvedHistoryTime ?? null;

  const closedHistoryTime = firstHistoryTime(history, (entry) =>
    isStatus(entry, "CLOSED"),
  );
  const closedEvidence =
    status === "CLOSED" || ticket.closedAt !== null || closedHistoryTime !== null;
  const closedTime = ticket.closedAt ?? closedHistoryTime ?? null;

  const steps: ProgressStep[] = [
    {
      id: "submitted",
      label: "Request Submitted",
      state: "done",
      timestamp: submittedTime,
    },
    {
      id: "assigned",
      label: "Request Assigned",
      state: assignedEvidence
        ? "done"
        : status === "NEW" || status === "OPEN"
          ? "current"
          : "pending",
      timestamp: assignedTime,
    },
    {
      id: "working",
      label: "Agent Working",
      state: !workingEvidence
        ? "pending"
        : status === "IN_PROGRESS" || reopened
          ? "current"
          : "done",
      timestamp: workingTime,
    },
  ];

  if (waitingApplicable) {
    steps.push({
      id: "waiting",
      label: "Waiting for Employee",
      state:
        status === "WAITING_FOR_EMPLOYEE"
          ? "current"
          : waitingTime && status !== "NEW" && status !== "OPEN" && status !== "CANCELLED"
            ? "done"
            : "pending",
      timestamp: waitingTime,
    });
  }

  steps.push(
    {
      id: "resolved",
      label: "Resolved",
      state: resolvedEvidence ? "done" : "pending",
      timestamp: resolvedTime,
    },
    {
      id: "closed",
      label: "Closed",
      state: closedEvidence
        ? "done"
        : status === "RESOLVED"
          ? "current"
          : "pending",
      timestamp: closedTime,
    },
  );

  return steps;
}
