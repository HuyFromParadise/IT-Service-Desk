import type { SortDirection, TicketResponse } from "@/types/api";

export const AGENT_TICKET_FILTER_KEYS = [
  "ticketNumber",
  "keyword",
  "status",
  "priority",
  "categoryId",
  "slaStatus",
  "createdFrom",
  "createdTo",
] as const;

export type AgentTicketFilterKey = (typeof AGENT_TICKET_FILTER_KEYS)[number];

export type AgentTicketFilters = Partial<
  Record<AgentTicketFilterKey, string>
>;

export interface AgentAssignedSummary {
  total: number;
  NEW: number;
  IN_PROGRESS: number;
  WAITING_FOR_EMPLOYEE: number;
  RESOLVED: number;
  OVERDUE: number;
}

const ACTIVE_STATUSES = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
]);

function isOverdue(ticket: TicketResponse, now: Date): boolean {
  if (!ACTIVE_STATUSES.has(ticket.status)) return false;
  if (ticket.slaStatus === "BREACHED") return true;
  if (!ticket.slaDueAt) return false;
  return Date.parse(ticket.slaDueAt) < now.getTime();
}

export function countAgentAssignedSummary(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AgentAssignedSummary {
  const summary: AgentAssignedSummary = {
    total: tickets.length,
    NEW: 0,
    IN_PROGRESS: 0,
    WAITING_FOR_EMPLOYEE: 0,
    RESOLVED: 0,
    OVERDUE: 0,
  };

  for (const ticket of tickets) {
    if (ticket.status === "NEW") summary.NEW += 1;
    else if (ticket.status === "IN_PROGRESS") summary.IN_PROGRESS += 1;
    else if (ticket.status === "WAITING_FOR_EMPLOYEE") {
      summary.WAITING_FOR_EMPLOYEE += 1;
    } else if (ticket.status === "RESOLVED") summary.RESOLVED += 1;

    if (isOverdue(ticket, now)) summary.OVERDUE += 1;
  }

  return summary;
}

function normalize(value: string | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

function startOfDay(value: string): number | null {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function endOfDay(value: string): number | null {
  const date = new Date(`${value}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

export function filterAgentTickets(
  tickets: readonly TicketResponse[],
  filters: AgentTicketFilters,
): TicketResponse[] {
  const ticketNumber = normalize(filters.ticketNumber);
  const keyword = normalize(filters.keyword);
  const status = filters.status?.trim() ?? "";
  const priority = filters.priority?.trim() ?? "";
  const categoryId = filters.categoryId?.trim() ?? "";
  const slaStatus = filters.slaStatus?.trim() ?? "";
  const createdFrom = filters.createdFrom
    ? startOfDay(filters.createdFrom)
    : null;
  const createdTo = filters.createdTo ? endOfDay(filters.createdTo) : null;

  return tickets.filter((ticket) => {
    if (ticketNumber && !ticket.ticketNumber.toLowerCase().includes(ticketNumber)) {
      return false;
    }
    if (
      keyword &&
      ![ticket.ticketNumber, ticket.title, ticket.createdByName ?? ""]
        .some((value) => value.toLowerCase().includes(keyword))
    ) {
      return false;
    }
    if (status && ticket.status !== status) return false;
    if (priority && ticket.priority !== priority) return false;
    if (
      categoryId &&
      String(ticket.categoryId ?? "") !== categoryId
    ) {
      return false;
    }
    if (slaStatus && (ticket.slaStatus ?? "") !== slaStatus) return false;

    const created = Date.parse(ticket.createdAt);
    if (createdFrom !== null && created < createdFrom) return false;
    if (createdTo !== null && created > createdTo) return false;

    return true;
  });
}

const PRIORITY_RANK: Record<TicketResponse["priority"], number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function byDate(
  left: TicketResponse,
  right: TicketResponse,
  field: "createdAt" | "updatedAt",
  direction: SortDirection,
): number {
  const delta = Date.parse(left[field]) - Date.parse(right[field]);
  const sign = direction === "ASC" ? 1 : -1;
  return delta * sign;
}

export function sortAgentTickets(
  tickets: readonly TicketResponse[],
  sortBy: string | null,
  direction: SortDirection,
): TicketResponse[] {
  const sorted = [...tickets];

  sorted.sort((left, right) => {
    switch (sortBy) {
      case "priority": {
        const delta = PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
        return direction === "ASC" ? delta : -delta;
      }
      case "slaDueAt": {
        // Undated tickets stay last regardless of direction.
        if (!left.slaDueAt && !right.slaDueAt) return 0;
        if (!left.slaDueAt) return 1;
        if (!right.slaDueAt) return -1;
        const delta = Date.parse(left.slaDueAt) - Date.parse(right.slaDueAt);
        return direction === "ASC" ? delta : -delta;
      }
      case "createdAt":
        return byDate(left, right, "createdAt", direction);
      case "updatedAt":
        return byDate(left, right, "updatedAt", direction);
      default:
        return 0;
    }
  });

  return sorted;
}

export const QUEUE_TABS = [
  { id: "new", label: "New Assigned", status: "NEW" },
  { id: "in-progress", label: "In Progress", status: "IN_PROGRESS" },
  { id: "waiting", label: "Waiting for Employee", status: "WAITING_FOR_EMPLOYEE" },
  { id: "reopened", label: "Reopened", status: "REOPENED" },
] as const;

export type QueueTabId = (typeof QUEUE_TABS)[number]["id"];

/** Unknown or missing tab values fall back to the first tab. */
export function parseQueueTab(raw: string | null | undefined): QueueTabId {
  const match = QUEUE_TABS.find((tab) => tab.id === raw);
  return match ? match.id : QUEUE_TABS[0].id;
}

export function queueTabStatus(tab: QueueTabId): string {
  return QUEUE_TABS.find((entry) => entry.id === tab)?.status ?? "NEW";
}

export function countQueueTabTickets(
  tickets: readonly TicketResponse[],
): Record<QueueTabId, number> {
  const counts: Record<QueueTabId, number> = {
    new: 0,
    "in-progress": 0,
    waiting: 0,
    reopened: 0,
  };

  for (const ticket of tickets) {
    const tab = QUEUE_TABS.find((entry) => entry.status === ticket.status);
    if (tab) counts[tab.id] += 1;
  }

  return counts;
}
