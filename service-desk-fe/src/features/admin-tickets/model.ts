import type {
  SlaStatusValue,
  SortDirection,
  TicketPriority,
  TicketResponse,
  TicketStatus,
} from "@/types/api";

export const ADMIN_TICKET_FILTER_KEYS = [
  "ticketNumber",
  "keyword",
  "departmentId",
  "categoryId",
  "priority",
  "status",
  "assignedToId",
  "createdById",
  "slaStatus",
  "createdFrom",
  "createdTo",
] as const;

export type AdminTicketFilterKey = (typeof ADMIN_TICKET_FILTER_KEYS)[number];

export type AdminTicketFilters = Partial<
  Record<AdminTicketFilterKey, string>
>;

export interface AdminTicketSummary {
  total: number;
  newTickets: number;
  inProgress: number;
  waitingForEmployee: number;
  resolved: number;
  closed: number;
  overdue: number;
}

const ACTIVE_STATUSES: ReadonlySet<string> = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
]);

function isActive(ticket: TicketResponse): boolean {
  return ACTIVE_STATUSES.has(ticket.status);
}

export function isAdminTicketOverdue(
  ticket: TicketResponse,
  now: Date = new Date(),
): boolean {
  if (!isActive(ticket)) return false;
  if (ticket.slaStatus === "BREACHED") return true;
  if (!ticket.slaDueAt) return false;
  const due = Date.parse(ticket.slaDueAt);
  return !Number.isNaN(due) && due < now.getTime();
}

export function countAdminTicketSummary(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AdminTicketSummary {
  const summary: AdminTicketSummary = {
    total: tickets.length,
    newTickets: 0,
    inProgress: 0,
    waitingForEmployee: 0,
    resolved: 0,
    closed: 0,
    overdue: 0,
  };

  for (const ticket of tickets) {
    if (ticket.status === "NEW") summary.newTickets += 1;
    if (ticket.status === "IN_PROGRESS") summary.inProgress += 1;
    if (ticket.status === "WAITING_FOR_EMPLOYEE") {
      summary.waitingForEmployee += 1;
    }
    if (ticket.status === "RESOLVED") summary.resolved += 1;
    if (ticket.status === "CLOSED") summary.closed += 1;
    if (isAdminTicketOverdue(ticket, now)) summary.overdue += 1;
  }

  return summary;
}

function normalize(value: string | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

function startOfDay(value: string): number | null {
  const date = new Date(`${value}T00:00:00`);
  const time = date.getTime();
  return Number.isNaN(time) ? null : time;
}

function endOfDay(value: string): number | null {
  const date = new Date(`${value}T23:59:59.999`);
  const time = date.getTime();
  return Number.isNaN(time) ? null : time;
}

export function filterAdminTickets(
  tickets: readonly TicketResponse[],
  filters: AdminTicketFilters,
): TicketResponse[] {
  const ticketNumber = normalize(filters.ticketNumber);
  const keyword = normalize(filters.keyword);
  const departmentId = filters.departmentId?.trim() ?? "";
  const categoryId = filters.categoryId?.trim() ?? "";
  const priority = filters.priority?.trim() ?? "";
  const status = filters.status?.trim() ?? "";
  const assignedToId = filters.assignedToId?.trim() ?? "";
  const createdById = filters.createdById?.trim() ?? "";
  const slaStatus = filters.slaStatus?.trim() ?? "";
  const createdFrom = filters.createdFrom
    ? startOfDay(filters.createdFrom)
    : null;
  const createdTo = filters.createdTo ? endOfDay(filters.createdTo) : null;

  return tickets.filter((ticket) => {
    if (
      ticketNumber &&
      !ticket.ticketNumber.toLowerCase().includes(ticketNumber)
    ) {
      return false;
    }
    if (
      keyword &&
      ![
        ticket.ticketNumber,
        ticket.title,
        ticket.description ?? "",
        ticket.createdByName ?? "",
        ticket.assignedToName ?? "",
        ticket.departmentName ?? "",
        ticket.categoryName ?? "",
      ].some((value) => value.toLowerCase().includes(keyword))
    ) {
      return false;
    }
    if (departmentId && String(ticket.departmentId ?? "") !== departmentId) {
      return false;
    }
    if (categoryId && String(ticket.categoryId ?? "") !== categoryId) {
      return false;
    }
    if (priority && ticket.priority !== priority) return false;
    if (status && ticket.status !== status) return false;
    if (assignedToId === "unassigned") {
      if (ticket.assignedToId !== null) return false;
    } else if (
      assignedToId &&
      String(ticket.assignedToId ?? "") !== assignedToId
    ) {
      return false;
    }
    if (createdById && String(ticket.createdById ?? "") !== createdById) {
      return false;
    }
    if (slaStatus && (ticket.slaStatus ?? "") !== slaStatus) return false;

    const created = Date.parse(ticket.createdAt);
    if (createdFrom !== null && (Number.isNaN(created) || created < createdFrom)) {
      return false;
    }
    if (createdTo !== null && (Number.isNaN(created) || created > createdTo)) {
      return false;
    }

    return true;
  });
}

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const STATUS_ORDER: Record<TicketStatus, number> = {
  NEW: 0,
  OPEN: 1,
  IN_PROGRESS: 2,
  WAITING_FOR_EMPLOYEE: 3,
  REOPENED: 4,
  RESOLVED: 5,
  CLOSED: 6,
  CANCELLED: 7,
};

const SLA_ORDER: Record<SlaStatusValue, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  ON_TRACK: 2,
  MET: 3,
  "N/A": 4,
};

function timeValue(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortAdminTickets(
  tickets: readonly TicketResponse[],
  sortBy: string | null,
  direction: SortDirection,
): TicketResponse[] {
  const sign = direction === "ASC" ? 1 : -1;
  const sorted = [...tickets];

  sorted.sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "priority":
        delta = PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
        break;
      case "status":
        delta = STATUS_ORDER[left.status] - STATUS_ORDER[right.status];
        break;
      case "slaStatus":
        delta =
          SLA_ORDER[left.slaStatus ?? "N/A"] -
          SLA_ORDER[right.slaStatus ?? "N/A"];
        break;
      case "ticketNumber":
        delta = left.ticketNumber.localeCompare(right.ticketNumber);
        break;
      case "updatedAt":
        delta = timeValue(left.updatedAt) - timeValue(right.updatedAt);
        break;
      case "createdAt":
      default:
        delta = timeValue(left.createdAt) - timeValue(right.createdAt);
        break;
    }
    if (delta !== 0) return delta * sign;
    return left.id - right.id;
  });

  return sorted;
}
