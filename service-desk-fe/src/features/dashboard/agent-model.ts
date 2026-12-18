import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import type {
  NotificationResponse,
  TicketResponse,
} from "@/types/api";

const ACTIVE_EXCLUDED_STATUSES: readonly TicketStatus[] = [
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
];

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const AT_RISK_WINDOW_MS = 2 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;

const TREND_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export type AgentStatusCounts = Record<TicketStatus, number>;
export type AgentPriorityCounts = Record<TicketPriority, number>;

export function countTicketsByAgentStatus(
  tickets: readonly TicketResponse[],
): AgentStatusCounts {
  const counts = Object.fromEntries(
    TICKET_STATUSES.map((status) => [status, 0]),
  ) as AgentStatusCounts;

  for (const ticket of tickets) {
    counts[ticket.status] += 1;
  }

  return counts;
}

export function countTicketsByAgentPriority(
  tickets: readonly TicketResponse[],
): AgentPriorityCounts {
  const counts = Object.fromEntries(
    TICKET_PRIORITIES.map((priority) => [priority, 0]),
  ) as AgentPriorityCounts;

  for (const ticket of tickets) {
    counts[ticket.priority] += 1;
  }

  return counts;
}

export function isResolvedToday(
  ticket: TicketResponse,
  now: Date = new Date(),
): boolean {
  if (!ticket.resolvedAt) return false;
  return dayKey(new Date(ticket.resolvedAt)) === dayKey(now);
}

export interface ResolutionTrendBucket {
  /** Local calendar day, e.g. `2026-12-18`. */
  key: string;
  /** Short display label, e.g. `Dec 18`. */
  label: string;
  count: number;
}

/** Daily resolution counts for the last `days` local days, oldest first. */
export function buildResolutionTrend(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
  days = 7,
): ResolutionTrendBucket[] {
  const resolvedKeys = tickets
    .filter((ticket) => ticket.resolvedAt !== null)
    .map((ticket) => dayKey(new Date(ticket.resolvedAt as string)));

  const buckets: ResolutionTrendBucket[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(now);
    day.setDate(day.getDate() - offset);
    const key = dayKey(day);
    buckets.push({
      key,
      label: TREND_DAY_FORMAT.format(day),
      count: resolvedKeys.filter((resolvedKey) => resolvedKey === key).length,
    });
  }

  return buckets;
}

function isPastDeadline(ticket: TicketResponse, now: Date): boolean {
  if (!ticket.slaDueAt) return false;
  return Date.parse(ticket.slaDueAt) < now.getTime();
}

function isBreached(ticket: TicketResponse, now: Date): boolean {
  return ticket.slaStatus === "BREACHED" || isPastDeadline(ticket, now);
}

function isAtRisk(ticket: TicketResponse, now: Date): boolean {
  if (isBreached(ticket, now)) return false;
  if (ticket.slaStatus === "AT_RISK") return true;
  if (!ticket.slaDueAt) return false;
  const remaining = Date.parse(ticket.slaDueAt) - now.getTime();
  return remaining >= 0 && remaining <= AT_RISK_WINDOW_MS;
}

/**
 * SLA urgency order: breached first, then earliest deadline, then higher
 * priority, then ticket number. Undated tickets sort last.
 */
export function sortPendingByUrgency(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): TicketResponse[] {
  return [...tickets].sort((left, right) => {
    const leftBreached = isBreached(left, now) ? 0 : 1;
    const rightBreached = isBreached(right, now) ? 0 : 1;
    if (leftBreached !== rightBreached) return leftBreached - rightBreached;

    const leftDue = left.slaDueAt ? Date.parse(left.slaDueAt) : null;
    const rightDue = right.slaDueAt ? Date.parse(right.slaDueAt) : null;
    if (leftDue !== null || rightDue !== null) {
      if (leftDue === null) return 1;
      if (rightDue === null) return -1;
      if (leftDue !== rightDue) return leftDue - rightDue;
    }

    const priorityDelta =
      PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
    if (priorityDelta !== 0) return priorityDelta;

    return left.ticketNumber.localeCompare(right.ticketNumber);
  });
}

/** Active (non-terminal) assigned tickets, most urgent first. */
export function getPendingAgentTasks(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): TicketResponse[] {
  const active = tickets.filter(
    (ticket) => !ACTIVE_EXCLUDED_STATUSES.includes(ticket.status),
  );
  return sortPendingByUrgency(active, now);
}

/** `3h 20m left` / `45m left` / `Due now` / `Overdue by 1h 5m` / null. */
export function formatTimeRemaining(
  slaDueAt: string | null,
  now: Date = new Date(),
): string | null {
  if (!slaDueAt) return null;

  const diff = Date.parse(slaDueAt) - now.getTime();
  const overdue = diff < 0;
  const abs = Math.abs(diff);

  if (abs < MINUTE_MS) return overdue ? "Overdue now" : "Due now";

  const totalMinutes = Math.floor(abs / MINUTE_MS);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const parts = [
    hours > 0 ? `${hours}h` : null,
    minutes > 0 ? `${minutes}m` : null,
  ].filter((part): part is string => part !== null);

  const duration = parts.join(" ");
  return overdue ? `Overdue by ${duration}` : `${duration} left`;
}

export type AgentAlertKind =
  | "critical"
  | "sla-breached"
  | "sla-at-risk"
  | "reopened"
  | "new-reply";

export interface AgentAlert {
  kind: AgentAlertKind;
  ticketId: number | null;
  ticketNumber: string | null;
  title: string;
  message: string;
  href: string | null;
}

function ticketAlertHref(ticketId: number): string {
  return `/agent/my-tickets?ticket=${ticketId}`;
}

const PUBLIC_REPLY_TITLE_PREFIX = "New Comment:";

function isEmployeeReply(notification: NotificationResponse): boolean {
  return (
    notification.type === "COMMENT_ADDED" &&
    !notification.isRead &&
    notification.title.startsWith(PUBLIC_REPLY_TITLE_PREFIX)
  );
}

/**
 * Important alerts for the agent dashboard. Ticket alerts only cover active
 * tickets; new replies come from unread public comment notifications.
 */
export function buildAgentAlerts(
  tickets: readonly TicketResponse[],
  replyNotifications: readonly NotificationResponse[],
  now: Date = new Date(),
): AgentAlert[] {
  const active = tickets.filter(
    (ticket) => !ACTIVE_EXCLUDED_STATUSES.includes(ticket.status),
  );
  const alerts: AgentAlert[] = [];

  const push = (
    kind: AgentAlertKind,
    ticket: TicketResponse,
    title: string,
  ) => {
    alerts.push({
      kind,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      title,
      message: ticket.title,
      href: ticketAlertHref(ticket.id),
    });
  };

  for (const ticket of active) {
    if (ticket.priority === "CRITICAL") {
      push("critical", ticket, `Critical priority — ${ticket.ticketNumber}`);
    }
  }
  for (const ticket of active) {
    if (isBreached(ticket, now)) {
      push("sla-breached", ticket, `SLA breached — ${ticket.ticketNumber}`);
    }
  }
  for (const ticket of active) {
    if (isAtRisk(ticket, now)) {
      push("sla-at-risk", ticket, `SLA at risk — ${ticket.ticketNumber}`);
    }
  }
  for (const ticket of active) {
    if (ticket.status === "REOPENED") {
      push("reopened", ticket, `Reopened — ${ticket.ticketNumber}`);
    }
  }
  for (const notification of replyNotifications) {
    if (!isEmployeeReply(notification)) continue;
    alerts.push({
      kind: "new-reply",
      ticketId: notification.ticketId,
      ticketNumber: notification.ticketNumber,
      title: notification.title,
      message: notification.message,
      href:
        notification.ticketId !== null
          ? ticketAlertHref(notification.ticketId)
          : null,
    });
  }

  return alerts;
}
