import type {
  HistoryActionType,
  SortDirection,
  TicketHistoryResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

export const MANAGER_TICKET_FILTER_KEYS = [
  "ticketNumber",
  "keyword",
  "status",
  "priority",
  "categoryId",
  "assignedToId",
  "createdById",
  "slaStatus",
  "createdFrom",
  "createdTo",
] as const;

export type ManagerTicketFilterKey =
  (typeof MANAGER_TICKET_FILTER_KEYS)[number];

export type ManagerTicketFilters = Partial<
  Record<ManagerTicketFilterKey, string>
>;

export interface ManagerTicketSummary {
  total: number;
  newTickets: number;
  unassigned: number;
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

export function isManagerTicketOverdue(
  ticket: TicketResponse,
  now: Date = new Date(),
): boolean {
  if (!isActive(ticket)) return false;
  if (ticket.slaStatus === "BREACHED") return true;
  if (!ticket.slaDueAt) return false;
  return Date.parse(ticket.slaDueAt) < now.getTime();
}

export function countManagerTicketSummary(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): ManagerTicketSummary {
  const summary: ManagerTicketSummary = {
    total: tickets.length,
    newTickets: 0,
    unassigned: 0,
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
    if (isActive(ticket) && ticket.assignedToId === null) {
      summary.unassigned += 1;
    }
    if (isManagerTicketOverdue(ticket, now)) summary.overdue += 1;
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

export function filterManagerTickets(
  tickets: readonly TicketResponse[],
  filters: ManagerTicketFilters,
): TicketResponse[] {
  const ticketNumber = normalize(filters.ticketNumber);
  const keyword = normalize(filters.keyword);
  const status = filters.status?.trim() ?? "";
  const priority = filters.priority?.trim() ?? "";
  const categoryId = filters.categoryId?.trim() ?? "";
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
      ].some((value) => value.toLowerCase().includes(keyword))
    ) {
      return false;
    }
    if (status && ticket.status !== status) return false;
    if (priority && ticket.priority !== priority) return false;
    if (categoryId && String(ticket.categoryId ?? "") !== categoryId) {
      return false;
    }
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

export function sortManagerTickets(
  tickets: readonly TicketResponse[],
  sortBy: string | null,
  direction: SortDirection,
): TicketResponse[] {
  const sorted = [...tickets];

  sorted.sort((left, right) => {
    switch (sortBy) {
      case "priority": {
        const delta =
          PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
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
      case "ticketNumber": {
        const delta = left.ticketNumber.localeCompare(right.ticketNumber);
        return direction === "ASC" ? delta : -delta;
      }
      default:
        return 0;
    }
  });

  return sorted;
}

/* ------------------------------------------------------------------ */
/* MGR-03: Ticket assignment                                          */
/* ------------------------------------------------------------------ */

/** Active-ticket count at which an agent is flagged as high workload. */
export const AGENT_WORKLOAD_CAPACITY = 5;

export interface AgentAssignmentOption {
  id: number;
  fullName: string;
  email: string;
  status: UserDetailResponse["status"];
  active: boolean;
  /** Derived from the backend user id because the API exposes no employee code. */
  employeeCode: string;
  supportedCategories: string[];
  activeTickets: number;
  workloadPercent: number;
  highWorkload: boolean;
  currentAgent: boolean;
  selectable: boolean;
}

export function buildAgentAssignmentOptions(
  agents: readonly UserDetailResponse[],
  tickets: readonly TicketResponse[],
  currentAgentId: number | null = null,
): AgentAssignmentOption[] {
  const ticketsByAgent = new Map<number, TicketResponse[]>();
  for (const ticket of tickets) {
    if (ticket.assignedToId === null) continue;
    const list = ticketsByAgent.get(ticket.assignedToId);
    if (list) list.push(ticket);
    else ticketsByAgent.set(ticket.assignedToId, [ticket]);
  }

  return agents
    .map((agent) => {
      const assigned = ticketsByAgent.get(agent.id) ?? [];
      const activeTickets = assigned.filter(isActive).length;
      const categories = new Set<string>();
      for (const ticket of assigned) {
        if (ticket.categoryName) categories.add(ticket.categoryName);
      }
      const active = agent.status === "ACTIVE";
      const currentAgent = agent.id === currentAgentId;
      return {
        id: agent.id,
        fullName: agent.fullName,
        email: agent.email,
        status: agent.status,
        active,
        employeeCode: `AG-${String(agent.id).padStart(4, "0")}`,
        supportedCategories: [...categories].sort((left, right) =>
          left.localeCompare(right),
        ),
        activeTickets,
        workloadPercent: Math.min(
          100,
          Math.round((activeTickets / AGENT_WORKLOAD_CAPACITY) * 100),
        ),
        highWorkload: activeTickets >= AGENT_WORKLOAD_CAPACITY,
        currentAgent,
        selectable: active && !currentAgent,
      };
    })
    .sort((left, right) => {
      if (left.active !== right.active) return left.active ? -1 : 1;
      return left.fullName.localeCompare(right.fullName);
    });
}

export function isAssignmentNoteValid(note: string): boolean {
  return note.trim().length > 0;
}

export function canSubmitAssignment(
  ticket: TicketResponse,
  agent: AgentAssignmentOption | undefined,
  note: string,
): boolean {
  return (
    agent !== undefined &&
    agent.selectable &&
    agent.id !== ticket.assignedToId &&
    isAssignmentNoteValid(note)
  );
}

/* ------------------------------------------------------------------ */
/* MGR-08: Assignment history                                         */
/* ------------------------------------------------------------------ */

export const ASSIGNMENT_HISTORY_FILTER_KEYS = [
  "ticketNumber",
  "agent",
  "assignedById",
  "dateFrom",
  "dateTo",
] as const;

export type AssignmentHistoryFilterKey =
  (typeof ASSIGNMENT_HISTORY_FILTER_KEYS)[number];

export type AssignmentHistoryFilters = Partial<
  Record<AssignmentHistoryFilterKey, string>
>;

const ASSIGNMENT_ACTION_TYPES: ReadonlySet<string> = new Set([
  "ASSIGNED",
  "REASSIGNED",
  "UNASSIGNED",
]);

export interface TicketHistoryBundle {
  ticket: TicketResponse;
  history: readonly TicketHistoryResponse[];
}

export interface AssignmentHistoryRow {
  id: number;
  ticketId: number;
  ticketNumber: string;
  previousAgent: string;
  newAgent: string;
  assignedBy: string;
  assignedById: number | null;
  actionType: HistoryActionType;
  note: string | null;
  assignedAt: string;
}

export function buildAssignmentHistoryRows(
  bundles: readonly TicketHistoryBundle[],
): AssignmentHistoryRow[] {
  const rows: AssignmentHistoryRow[] = [];
  for (const bundle of bundles) {
    for (const entry of bundle.history) {
      if (!ASSIGNMENT_ACTION_TYPES.has(entry.actionType)) continue;
      rows.push({
        id: entry.id,
        ticketId: bundle.ticket.id,
        ticketNumber: bundle.ticket.ticketNumber,
        previousAgent: entry.oldValue?.trim() || "Unassigned",
        newAgent: entry.newValue?.trim() || "Unassigned",
        assignedBy: entry.changedByName?.trim() || "System",
        assignedById: entry.changedById,
        actionType: entry.actionType,
        note: entry.note?.trim() || null,
        assignedAt: entry.createdAt,
      });
    }
  }
  return rows;
}

export function filterAssignmentHistory(
  rows: readonly AssignmentHistoryRow[],
  filters: AssignmentHistoryFilters,
): AssignmentHistoryRow[] {
  const ticketNumber = normalize(filters.ticketNumber);
  const agent = normalize(filters.agent);
  const assignedById = filters.assignedById?.trim() ?? "";
  const dateFrom = filters.dateFrom ? startOfDay(filters.dateFrom) : null;
  const dateTo = filters.dateTo ? endOfDay(filters.dateTo) : null;

  return rows.filter((row) => {
    if (
      ticketNumber &&
      !row.ticketNumber.toLowerCase().includes(ticketNumber)
    ) {
      return false;
    }
    if (agent) {
      const matchesAgent =
        row.previousAgent.toLowerCase().includes(agent) ||
        row.newAgent.toLowerCase().includes(agent);
      if (!matchesAgent) return false;
    }
    if (assignedById) {
      if (assignedById === "system") {
        if (row.assignedById !== null) return false;
      } else if (String(row.assignedById ?? "") !== assignedById) {
        return false;
      }
    }

    const assignedAt = Date.parse(row.assignedAt);
    if (dateFrom !== null && (Number.isNaN(assignedAt) || assignedAt < dateFrom)) {
      return false;
    }
    if (dateTo !== null && (Number.isNaN(assignedAt) || assignedAt > dateTo)) {
      return false;
    }
    return true;
  });
}

export function sortAssignmentHistory(
  rows: readonly AssignmentHistoryRow[],
  sortBy: string | null,
  direction: SortDirection,
): AssignmentHistoryRow[] {
  const sorted = [...rows];
  sorted.sort((left, right) => {
    if (sortBy === "ticketNumber") {
      const delta = left.ticketNumber.localeCompare(right.ticketNumber);
      return direction === "ASC" ? delta : -delta;
    }
    const leftTime = Date.parse(left.assignedAt);
    const rightTime = Date.parse(right.assignedAt);
    const delta =
      (Number.isNaN(leftTime) ? 0 : leftTime) -
      (Number.isNaN(rightTime) ? 0 : rightTime);
    return direction === "ASC" ? delta : -delta;
  });
  return sorted;
}
