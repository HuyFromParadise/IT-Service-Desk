import { formatTimeRemaining } from "@/features/dashboard/agent-model";
import { formatDate } from "@/lib/format";
import type {
  TicketHistoryResponse,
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
