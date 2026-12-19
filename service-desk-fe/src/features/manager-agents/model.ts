import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import {
  isActiveTicket,
  isOverdueTicket,
  isSlaMetTicket,
} from "@/features/manager-dashboard/model";
import type {
  SortDirection,
  TicketResponse,
  UserDetailResponse,
  UserStatus,
} from "@/types/api";

const HOUR_MS = 60 * 60 * 1000;
const RECENTLY_RESOLVED_LIMIT = 5;

const RESOLVED_STATUSES: ReadonlySet<TicketStatus> = new Set([
  "RESOLVED",
  "CLOSED",
]);

export const AGENT_DIRECTORY_SORTABLE_COLUMNS = [
  "agentName",
  "email",
  "status",
  "assignedTickets",
  "inProgressTickets",
  "resolvedTickets",
  "overdueTickets",
] as const;

export type AgentDirectorySortKey =
  (typeof AGENT_DIRECTORY_SORTABLE_COLUMNS)[number];

export interface AgentSlaCompliance {
  trackedTickets: number;
  metTickets: number;
  breachedTickets: number;
  complianceRate: number | null;
}

export interface AgentDirectoryRow {
  agentId: number;
  agentName: string;
  email: string;
  status: UserStatus;
  departmentName: string | null;
  assignedTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  overdueTickets: number;
}

export interface AgentStats extends AgentDirectoryRow {
  /** Active tickets currently assigned to the agent. */
  activeTickets: number;
  newTickets: number;
  waitingForEmployeeTickets: number;
  averageResolutionHours: number | null;
  totalTickets: number;
  priorityCounts: Record<TicketPriority, number>;
  statusCounts: Record<TicketStatus, number>;
  sla: AgentSlaCompliance;
  activeTicketList: TicketResponse[];
  recentlyResolved: TicketResponse[];
}

export type AgentWorkloadRow = AgentStats;

function emptyStatusCounts(): Record<TicketStatus, number> {
  return Object.fromEntries(
    TICKET_STATUSES.map((status) => [status, 0]),
  ) as Record<TicketStatus, number>;
}

function emptyPriorityCounts(): Record<TicketPriority, number> {
  return Object.fromEntries(
    TICKET_PRIORITIES.map((priority) => [priority, 0]),
  ) as Record<TicketPriority, number>;
}

/**
 * Aggregate a single agent's tickets. Only tickets currently attributed to the
 * agent are counted; department scoping comes from the roster and backend.
 */
export function buildAgentStats(
  agent: UserDetailResponse,
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AgentStats {
  const priorityCounts = emptyPriorityCounts();
  const statusCounts = emptyStatusCounts();
  const activeTicketList: TicketResponse[] = [];
  const resolvedTickets: TicketResponse[] = [];
  let totalResolutionHours = 0;
  let resolutionSamples = 0;
  let trackedTickets = 0;
  let metTickets = 0;

  for (const ticket of tickets) {
    if (ticket.assignedToId !== agent.id) continue;

    const active = isActiveTicket(ticket);
    if (active) {
      activeTicketList.push(ticket);
      priorityCounts[ticket.priority] += 1;
      statusCounts[ticket.status] += 1;
    }

    const resolved = RESOLVED_STATUSES.has(ticket.status);
    if (resolved) {
      // TicketResponse has no resolver id, so resolved/closed tickets are
      // attributed to their current assignee.
      resolvedTickets.push(ticket);
      if (ticket.resolvedAt) {
        const created = Date.parse(ticket.createdAt);
        const finished = Date.parse(ticket.resolvedAt);
        if (!Number.isNaN(created) && !Number.isNaN(finished)) {
          totalResolutionHours += Math.max(0, finished - created) / HOUR_MS;
          resolutionSamples += 1;
        }
      }
    }

    const slaMet = isSlaMetTicket(ticket, now);
    if (slaMet !== null) {
      trackedTickets += 1;
      if (slaMet) metTickets += 1;
    }
  }

  const sortedResolved = [...resolvedTickets].sort((left, right) => {
    const leftTime = left.resolvedAt ? Date.parse(left.resolvedAt) : 0;
    const rightTime = right.resolvedAt ? Date.parse(right.resolvedAt) : 0;
    return rightTime - leftTime;
  });

  return {
    agentId: agent.id,
    agentName: agent.fullName,
    email: agent.email,
    status: agent.status,
    departmentName: agent.departmentName,
    assignedTickets: activeTicketList.length,
    inProgressTickets: statusCounts.IN_PROGRESS,
    resolvedTickets: resolvedTickets.length,
    overdueTickets: activeTicketList.filter((ticket) =>
      isOverdueTicket(ticket, now),
    ).length,
    activeTickets: activeTicketList.length,
    newTickets: statusCounts.NEW,
    waitingForEmployeeTickets: statusCounts.WAITING_FOR_EMPLOYEE,
    averageResolutionHours:
      resolutionSamples === 0
        ? null
        : totalResolutionHours / resolutionSamples,
    totalTickets: tickets.filter((ticket) => ticket.assignedToId === agent.id)
      .length,
    priorityCounts,
    statusCounts,
    sla: {
      trackedTickets,
      metTickets,
      breachedTickets: trackedTickets - metTickets,
      complianceRate:
        trackedTickets === 0
          ? null
          : Math.round((metTickets / trackedTickets) * 100),
    },
    activeTicketList,
    recentlyResolved: sortedResolved.slice(0, RECENTLY_RESOLVED_LIMIT),
  };
}

export function buildAgentDirectoryRows(
  agents: readonly UserDetailResponse[],
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AgentDirectoryRow[] {
  return agents.map((agent) => {
    const stats = buildAgentStats(agent, tickets, now);
    return {
      agentId: stats.agentId,
      agentName: stats.agentName,
      email: stats.email,
      status: stats.status,
      departmentName: stats.departmentName,
      assignedTickets: stats.assignedTickets,
      inProgressTickets: stats.inProgressTickets,
      resolvedTickets: stats.resolvedTickets,
      overdueTickets: stats.overdueTickets,
    };
  });
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

export function sortAgentDirectoryRows(
  rows: readonly AgentDirectoryRow[],
  sortBy: string | null,
  direction: SortDirection,
): AgentDirectoryRow[] {
  const sign = direction === "ASC" ? 1 : -1;
  const sorted = [...rows];

  sorted.sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "email":
        delta = compareText(left.email, right.email);
        break;
      case "status":
        delta = compareText(left.status, right.status);
        break;
      case "assignedTickets":
        delta = left.assignedTickets - right.assignedTickets;
        break;
      case "inProgressTickets":
        delta = left.inProgressTickets - right.inProgressTickets;
        break;
      case "resolvedTickets":
        delta = left.resolvedTickets - right.resolvedTickets;
        break;
      case "overdueTickets":
        delta = left.overdueTickets - right.overdueTickets;
        break;
      case "agentName":
      default:
        delta = compareText(left.agentName, right.agentName);
        break;
    }
    if (delta !== 0) return delta * sign;
    return compareText(left.agentName, right.agentName);
  });

  return sorted;
}

export function buildAgentWorkloadRows(
  agents: readonly UserDetailResponse[],
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AgentWorkloadRow[] {
  return agents.map((agent) => buildAgentStats(agent, tickets, now));
}

export function agentHasActiveWorkload(
  row: Pick<AgentWorkloadRow, "activeTickets">,
): boolean {
  return row.activeTickets > 0;
}

export function findAgentById(
  agents: readonly UserDetailResponse[],
  agentId: number,
): UserDetailResponse | undefined {
  return agents.find((agent) => agent.id === agentId);
}

export function parseAgentId(search: string): number | null {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const raw = params.get("agent");
  if (!raw || !/^[1-9]\d*$/.test(raw)) return null;
  return Number(raw);
}
