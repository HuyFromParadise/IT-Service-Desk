import { TICKET_PRIORITY_META, TICKET_STATUS_META } from "@/constants/ticket";
import { formatTimeRemaining } from "@/features/dashboard/agent-model";
import { formatDate } from "@/lib/format";
import type {
  TicketHistoryResponse,
  TicketPriority,
  TicketResponse,
  TicketStatus,
} from "@/types/api";

const TERMINAL_STATUSES: readonly TicketStatus[] = ["CLOSED", "CANCELLED"];
const AT_RISK_WINDOW_MS = 2 * 60 * 60 * 1000;

export const SLA_BREACH_MESSAGE =
  "This ticket has exceeded its resolution deadline.";
export const SLA_APPROACHING_MESSAGE =
  "The resolution deadline is approaching.";

/** Preserve list filters/page/sort while leaving the detail view. */
export function buildAgentBackHref(search: string): string {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  params.delete("ticket");
  const query = params.toString();
  return `/agent/my-tickets${query ? `?${query}` : ""}`;
}

export interface AgentSlaInfo {
  hasDeadline: boolean;
  deadlineLabel: string;
  remainingLabel: string | null;
  isBreached: boolean;
  isApproaching: boolean;
  breachMessage: string | null;
  approachingMessage: string | null;
}

/**
 * Resolution-SLA presentation helpers. A past deadline counts as breached
 * even when the stored status is stale, and the remaining label is never
 * negative (formatTimeRemaining renders overdue copy instead).
 */
export function getSlaInfo(
  ticket: TicketResponse,
  now: Date = new Date(),
): AgentSlaInfo {
  if (!ticket.slaDueAt) {
    return {
      hasDeadline: false,
      deadlineLabel: "—",
      remainingLabel: null,
      isBreached: false,
      isApproaching: false,
      breachMessage: null,
      approachingMessage: null,
    };
  }

  const remaining = Date.parse(ticket.slaDueAt) - now.getTime();
  const isBreached = ticket.slaStatus === "BREACHED" || remaining < 0;
  const isApproaching = !isBreached && remaining <= AT_RISK_WINDOW_MS;

  return {
    hasDeadline: true,
    deadlineLabel: formatDate(ticket.slaDueAt),
    remainingLabel: formatTimeRemaining(ticket.slaDueAt, now),
    isBreached,
    isApproaching,
    breachMessage: isBreached ? SLA_BREACH_MESSAGE : null,
    approachingMessage: isApproaching ? SLA_APPROACHING_MESSAGE : null,
  };
}

export interface AgentAssignmentInfo {
  agentName: string;
  assignedByName: string | null;
  assignedAt: string;
  note: string | null;
}

/**
 * The ticket API has no assignment metadata, so derive the latest
 * ASSIGNED/REASSIGNED entry from history; UNASSIGNED clears it.
 */
export function deriveAssignmentInfo(
  history: readonly TicketHistoryResponse[],
): AgentAssignmentInfo | null {
  let info: AgentAssignmentInfo | null = null;

  for (const entry of history) {
    if (entry.actionType === "ASSIGNED" || entry.actionType === "REASSIGNED") {
      info = {
        agentName: entry.newValue ?? "Unknown agent",
        assignedByName: entry.changedByName,
        assignedAt: entry.createdAt,
        note: entry.note,
      };
    } else if (entry.actionType === "UNASSIGNED") {
      info = null;
    }
  }

  return info;
}

/** Mirrors the backend rule: uploader only, and never on terminal tickets. */
export function canDeleteAttachment(
  uploadedById: number | null,
  currentUserId: number | null,
  status: TicketStatus,
): boolean {
  if (TERMINAL_STATUSES.includes(status)) return false;
  return (
    uploadedById !== null &&
    currentUserId !== null &&
    uploadedById === currentUserId
  );
}

/**
 * Status transitions the assigned agent is allowed to perform. Mirrors
 * TicketWorkflowValidator for a non-manager, non-creator actor: NEW must be
 * opened by a manager, CLOSED/CANCELLED are terminal, and RESOLVED can only
 * be closed/reopened by the creator or a manager.
 */
const AGENT_STATUS_TARGETS: Record<TicketStatus, readonly TicketStatus[]> = {
  NEW: [],
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["WAITING_FOR_EMPLOYEE", "RESOLVED"],
  WAITING_FOR_EMPLOYEE: ["IN_PROGRESS"],
  RESOLVED: [],
  CLOSED: [],
  REOPENED: ["IN_PROGRESS"],
  CANCELLED: [],
};

export interface AgentActionAvailability {
  canComment: boolean;
  canUpload: boolean;
  canStartWorking: boolean;
  canContinueWorking: boolean;
  canRequestInfo: boolean;
  canResolve: boolean;
  statusTargets: TicketStatus[];
}

export function getAgentActionAvailability(
  status: TicketStatus,
): AgentActionAvailability {
  const terminal = TERMINAL_STATUSES.includes(status);
  const statusTargets = [...AGENT_STATUS_TARGETS[status]];

  return {
    canComment: !terminal,
    canUpload: !terminal,
    canStartWorking: status === "OPEN",
    canContinueWorking:
      status === "WAITING_FOR_EMPLOYEE" || status === "REOPENED",
    canRequestInfo: statusTargets.includes("WAITING_FOR_EMPLOYEE"),
    canResolve: statusTargets.includes("RESOLVED"),
    statusTargets,
  };
}

export interface ResolutionInput {
  summary: string;
  details?: string;
  rootCause?: string;
}

/**
 * The backend stores one resolution note, so summary, details and optional
 * root cause are composed into that note. A blank summary blocks resolving.
 */
export function buildResolutionNote(input: ResolutionInput): string | null {
  const summary = input.summary.trim();
  if (!summary) return null;

  const parts = [`Resolution Summary: ${summary}`];
  const details = input.details?.trim();
  if (details) parts.push(`Resolution Details: ${details}`);
  const rootCause = input.rootCause?.trim();
  if (rootCause) parts.push(`Root Cause: ${rootCause}`);
  return parts.join("\n\n");
}

export type HistoryCategory =
  | "created"
  | "assigned"
  | "status"
  | "priority"
  | "category"
  | "department"
  | "comment"
  | "attachment"
  | "resolved"
  | "closed"
  | "reopened"
  | "cancelled";

export interface HistoryPresentation {
  label: string;
  detail: string | null;
  category: HistoryCategory;
}

function humanizeHistoryValue(value: string | null): string | null {
  if (!value) return null;
  if (value in TICKET_STATUS_META) {
    return TICKET_STATUS_META[value as TicketStatus].label;
  }
  if (value in TICKET_PRIORITY_META) {
    return TICKET_PRIORITY_META[value as TicketPriority].label;
  }
  if (value === "PUBLIC_COMMENT") return "Public reply";
  if (value === "INTERNAL_NOTE") return "Internal note";
  return value;
}

function describeTransition(
  oldValue: string | null,
  newValue: string | null,
): string | null {
  const from = humanizeHistoryValue(oldValue);
  const to = humanizeHistoryValue(newValue);
  if (from && to) return `${from} to ${to}`;
  return to ?? from;
}

export function describeHistoryEntry(
  entry: TicketHistoryResponse,
): HistoryPresentation {
  switch (entry.actionType) {
    case "CREATED":
      return { label: "Ticket created", detail: null, category: "created" };
    case "STATUS_CHANGED":
      return {
        label: "Status changed",
        detail: describeTransition(entry.oldValue, entry.newValue),
        category: "status",
      };
    case "ASSIGNED":
      return {
        label: "Agent assigned",
        detail: humanizeHistoryValue(entry.newValue),
        category: "assigned",
      };
    case "REASSIGNED":
      return {
        label: "Agent reassigned",
        detail: humanizeHistoryValue(entry.newValue),
        category: "assigned",
      };
    case "UNASSIGNED":
      return {
        label: "Agent unassigned",
        detail: humanizeHistoryValue(entry.oldValue),
        category: "assigned",
      };
    case "PRIORITY_CHANGED":
      return {
        label: "Priority changed",
        detail: describeTransition(entry.oldValue, entry.newValue),
        category: "priority",
      };
    case "CATEGORY_CHANGED":
      return {
        label: "Category changed",
        detail: describeTransition(entry.oldValue, entry.newValue),
        category: "category",
      };
    case "DEPARTMENT_CHANGED":
      return {
        label: "Department changed",
        detail: describeTransition(entry.oldValue, entry.newValue),
        category: "department",
      };
    case "COMMENT_ADDED":
      return {
        label: "Comment added",
        detail: humanizeHistoryValue(entry.newValue),
        category: "comment",
      };
    case "COMMENT_DELETED":
      return {
        label: "Comment deleted",
        detail: null,
        category: "comment",
      };
    case "ATTACHMENT_ADDED":
    case "ATTACHMENT_UPLOADED":
      return {
        label: "Attachment uploaded",
        detail: entry.newValue,
        category: "attachment",
      };
    case "ATTACHMENT_DELETED":
      return {
        label: "Attachment deleted",
        detail: entry.oldValue,
        category: "attachment",
      };
    case "RESOLVED":
      return { label: "Ticket resolved", detail: null, category: "resolved" };
    case "CLOSED":
      return { label: "Ticket closed", detail: null, category: "closed" };
    case "REOPENED":
      return { label: "Ticket reopened", detail: null, category: "reopened" };
    case "CANCELLED":
      return { label: "Ticket cancelled", detail: null, category: "cancelled" };
  }
}
