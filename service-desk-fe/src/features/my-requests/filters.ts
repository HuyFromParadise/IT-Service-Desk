import type { TableDefaults } from "@/hooks/use-table-state";
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import type { TicketResponse } from "@/types/api";

export const MY_REQUESTS_FILTER_KEYS = [
  "ticketNumber",
  "subject",
  "categoryId",
  "status",
  "priority",
  "createdFrom",
  "createdTo",
] as const;

export const MY_REQUESTS_TABLE_DEFAULTS: TableDefaults = {
  page: 1,
  size: 10,
  sortBy: "updatedAt",
  direction: "DESC",
  filterKeys: MY_REQUESTS_FILTER_KEYS,
};

export type MyRequestFilters = Partial<
  Record<(typeof MY_REQUESTS_FILTER_KEYS)[number], string>
>;

export interface MyRequestSummary {
  total: number;
  NEW: number;
  OPEN: number;
  IN_PROGRESS: number;
  WAITING_FOR_EMPLOYEE: number;
  RESOLVED: number;
  CLOSED: number;
}

const SUMMARY_STATUSES = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "RESOLVED",
  "CLOSED",
] as const;

export const EMPTY_MY_REQUEST_SUMMARY: MyRequestSummary = {
  total: 0,
  NEW: 0,
  OPEN: 0,
  IN_PROGRESS: 0,
  WAITING_FOR_EMPLOYEE: 0,
  RESOLVED: 0,
  CLOSED: 0,
};

const PRIORITY_RANK: Record<TicketPriority, number> = Object.fromEntries(
  TICKET_PRIORITIES.map((priority, index) => [priority, index]),
) as Record<TicketPriority, number>;

const STATUS_RANK: Record<TicketStatus, number> = Object.fromEntries(
  TICKET_STATUSES.map((status, index) => [status, index]),
) as Record<TicketStatus, number>;

export function countMyRequestSummary(
  tickets: readonly TicketResponse[],
): MyRequestSummary {
  const summary: MyRequestSummary = {
    ...EMPTY_MY_REQUEST_SUMMARY,
    total: tickets.length,
  };

  for (const ticket of tickets) {
    if ((SUMMARY_STATUSES as readonly string[]).includes(ticket.status)) {
      summary[ticket.status as (typeof SUMMARY_STATUSES)[number]] += 1;
    }
  }

  return summary;
}

function normalizeText(value: string | undefined): string {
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

export function filterMyTickets(
  tickets: readonly TicketResponse[],
  filters: MyRequestFilters,
): TicketResponse[] {
  const ticketNumber = normalizeText(filters.ticketNumber);
  const subject = normalizeText(filters.subject);
  const categoryId = filters.categoryId?.trim() ?? "";
  const status = filters.status?.trim() ?? "";
  const priority = filters.priority?.trim() ?? "";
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
    if (subject && !ticket.title.toLowerCase().includes(subject)) {
      return false;
    }
    if (categoryId && String(ticket.categoryId) !== categoryId) {
      return false;
    }
    if (status && ticket.status !== status) {
      return false;
    }
    if (priority && ticket.priority !== priority) {
      return false;
    }

    const created = new Date(ticket.createdAt).getTime();
    if (
      createdFrom !== null &&
      !Number.isNaN(created) &&
      created < createdFrom
    ) {
      return false;
    }
    if (createdTo !== null && !Number.isNaN(created) && created > createdTo) {
      return false;
    }

    return true;
  });
}

function timestamp(value: string): number {
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortValue(
  ticket: TicketResponse,
  sortBy: string,
): string | number {
  switch (sortBy) {
    case "ticketNumber":
      return ticket.ticketNumber.toLowerCase();
    case "title":
      return ticket.title.toLowerCase();
    case "categoryName":
      return (ticket.categoryName ?? "").toLowerCase();
    case "priority":
      return PRIORITY_RANK[ticket.priority] ?? 0;
    case "status":
      return STATUS_RANK[ticket.status] ?? 0;
    case "assignedToName":
      return (ticket.assignedToName ?? "").toLowerCase();
    case "createdAt":
      return timestamp(ticket.createdAt);
    case "updatedAt":
    default:
      return timestamp(ticket.updatedAt);
  }
}

export function sortMyTickets(
  tickets: readonly TicketResponse[],
  sortBy: string | null,
  direction: "ASC" | "DESC",
): TicketResponse[] {
  const field = sortBy || "updatedAt";
  const factor = direction === "ASC" ? 1 : -1;

  return [...tickets].sort((left, right) => {
    const a = sortValue(left, field);
    const b = sortValue(right, field);
    const comparison =
      typeof a === "number" && typeof b === "number"
        ? a - b
        : String(a).localeCompare(String(b), undefined, {
            sensitivity: "base",
          });
    if (comparison !== 0) return comparison * factor;
    return left.id - right.id;
  });
}

export type TicketDetailAction = "comment" | "respond" | "history";

/** Preserve list filters/page/sort while opening a ticket detail action. */
export function buildTicketDetailHref(
  ticketId: number,
  action: TicketDetailAction | null,
  search: string | URLSearchParams,
): string {
  const params = new URLSearchParams(
    typeof search === "string" ? search : search.toString(),
  );
  params.set("ticket", String(ticketId));
  if (action) {
    params.set("action", action);
  } else {
    params.delete("action");
  }
  const query = params.toString();
  return `/employee/my-requests${query ? `?${query}` : ""}`;
}
