import {
  SLA_STATUSES,
  type SlaStatus,
  type SlaStatusValue,
  type TicketStatus,
} from "@/constants/ticket";
import type { SlaComplianceDto, TicketResponse } from "@/types/api";

const HOUR_MS = 60 * 60 * 1000;
const AT_RISK_WINDOW_MS = 2 * HOUR_MS;

const ACTIVE_STATUSES: ReadonlySet<TicketStatus> = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
]);

export interface SlaFilters {
  priority: string;
  assignedToId: string;
  slaStatus: string;
  deadlineFrom: string;
  deadlineTo: string;
}

export const EMPTY_SLA_FILTERS: SlaFilters = {
  priority: "",
  assignedToId: "",
  slaStatus: "",
  deadlineFrom: "",
  deadlineTo: "",
};

export interface SlaSummary {
  total: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  met: number;
  notApplicable: number;
  responseBreaches: number;
  resolutionBreaches: number;
}

export interface SlaTicketRow {
  ticket: TicketResponse;
  liveStatus: SlaStatusValue;
}

export const SLA_FILTER_STATUSES: readonly SlaStatus[] = SLA_STATUSES;

function isActiveStatus(status: TicketStatus): boolean {
  return ACTIVE_STATUSES.has(status);
}

/**
 * Recomputes the live SLA state from due dates and the current clock, matching
 * backend `computeSlaStatus` semantics so the UI stays accurate between
 * refreshes.
 */
export function computeLiveSlaStatus(
  ticket: TicketResponse,
  now: Date = new Date(),
): SlaStatusValue {
  if (
    ticket.status === "CANCELLED" ||
    (ticket.slaStatus as string | null) === "N/A"
  ) {
    return "N/A";
  }
  if (!ticket.slaDueAt) return "N/A";

  const due = Date.parse(ticket.slaDueAt);
  if (Number.isNaN(due)) return "N/A";

  if (ticket.status === "RESOLVED" || ticket.status === "CLOSED") {
    const end = ticket.resolvedAt
      ? Date.parse(ticket.resolvedAt)
      : now.getTime();
    if (Number.isNaN(end)) return "BREACHED";
    return end > due ? "BREACHED" : "MET";
  }

  if (!isActiveStatus(ticket.status)) return "N/A";

  const remaining = due - now.getTime();
  if (remaining < 0) return "BREACHED";
  if (remaining < AT_RISK_WINDOW_MS) return "AT_RISK";
  return "ON_TRACK";
}

export function summarizeSlaTickets(
  tickets: readonly TicketResponse[],
  compliance: SlaComplianceDto | undefined,
  now: Date = new Date(),
): SlaSummary {
  const summary: SlaSummary = {
    total: tickets.length,
    onTrack: 0,
    atRisk: 0,
    breached: 0,
    met: 0,
    notApplicable: 0,
    responseBreaches: compliance?.responseBreachedCount ?? 0,
    resolutionBreaches: compliance?.resolutionBreachedCount ?? 0,
  };

  for (const ticket of tickets) {
    const status = computeLiveSlaStatus(ticket, now);
    switch (status) {
      case "ON_TRACK":
        summary.onTrack += 1;
        break;
      case "AT_RISK":
        summary.atRisk += 1;
        break;
      case "BREACHED":
        summary.breached += 1;
        break;
      case "MET":
        summary.met += 1;
        break;
      default:
        summary.notApplicable += 1;
    }
  }

  return summary;
}

function parseLocalDay(value: string, endOfDay = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export function filterSlaTickets(
  tickets: readonly TicketResponse[],
  filters: SlaFilters,
  now: Date = new Date(),
): TicketResponse[] {
  const from = filters.deadlineFrom
    ? parseLocalDay(filters.deadlineFrom)
    : null;
  const to = filters.deadlineTo
    ? parseLocalDay(filters.deadlineTo, true)
    : null;

  return tickets.filter((ticket) => {
    if (filters.priority && ticket.priority !== filters.priority) {
      return false;
    }

    if (filters.assignedToId === "unassigned") {
      if (ticket.assignedToId !== null) return false;
    } else if (filters.assignedToId) {
      const agentId = Number(filters.assignedToId);
      if (!Number.isFinite(agentId) || ticket.assignedToId !== agentId) {
        return false;
      }
    }

    if (
      filters.slaStatus &&
      computeLiveSlaStatus(ticket, now) !== filters.slaStatus
    ) {
      return false;
    }

    if (from !== null || to !== null) {
      if (!ticket.slaDueAt) return false;
      const due = Date.parse(ticket.slaDueAt);
      if (Number.isNaN(due)) return false;
      if (from !== null && due < from) return false;
      if (to !== null && due > to) return false;
    }

    return true;
  });
}

const STATUS_RANK: Record<SlaStatusValue, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  ON_TRACK: 2,
  MET: 3,
  "N/A": 4,
};

export function sortSlaTickets(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): TicketResponse[] {
  return [...tickets].sort((left, right) => {
    const leftStatus = computeLiveSlaStatus(left, now);
    const rightStatus = computeLiveSlaStatus(right, now);
    const rank = STATUS_RANK[leftStatus] - STATUS_RANK[rightStatus];
    if (rank !== 0) return rank;

    const leftDue = left.slaDueAt ? Date.parse(left.slaDueAt) : Number.NaN;
    const rightDue = right.slaDueAt ? Date.parse(right.slaDueAt) : Number.NaN;
    if (Number.isNaN(leftDue) && Number.isNaN(rightDue)) {
      return left.id - right.id;
    }
    if (Number.isNaN(leftDue)) return 1;
    if (Number.isNaN(rightDue)) return -1;
    if (leftDue !== rightDue) return leftDue - rightDue;
    return left.id - right.id;
  });
}

export function buildSlaRows(
  tickets: readonly TicketResponse[],
  filters: SlaFilters,
  now: Date = new Date(),
): SlaTicketRow[] {
  return sortSlaTickets(filterSlaTickets(tickets, filters, now), now).map(
    (ticket) => ({
      ticket,
      liveStatus: computeLiveSlaStatus(ticket, now),
    }),
  );
}

export function getBreachedTickets(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): TicketResponse[] {
  return sortSlaTickets(
    tickets.filter(
      (ticket) => computeLiveSlaStatus(ticket, now) === "BREACHED",
    ),
    now,
  );
}

function csvCell(value: string | null | undefined): string {
  let text = value ?? "";
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function isoOrEmpty(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export interface SlaCsvFilterOption {
  priorityLabel?: (value: string) => string;
  agentLabel?: (value: string) => string;
  statusLabel?: (value: string) => string;
}

/**
 * Exports SLA rows along with the active filters, so a downloaded report is
 * self-describing and cannot be mistaken for the full ticket list.
 */
export function buildSlaCsv(
  rows: readonly SlaTicketRow[],
  filters: SlaFilters,
  options: SlaCsvFilterOption = {},
): string {
  const filterLines: string[] = [];
  if (filters.priority) {
    filterLines.push(
      `Priority,${csvCell(options.priorityLabel?.(filters.priority) ?? filters.priority)}`,
    );
  }
  if (filters.assignedToId) {
    filterLines.push(
      `Agent,${csvCell(
        options.agentLabel?.(filters.assignedToId) ??
          (filters.assignedToId === "unassigned"
            ? "Unassigned"
            : filters.assignedToId),
      )}`,
    );
  }
  if (filters.slaStatus) {
    filterLines.push(
      `SLA Status,${csvCell(options.statusLabel?.(filters.slaStatus) ?? filters.slaStatus)}`,
    );
  }
  if (filters.deadlineFrom) {
    filterLines.push(`Deadline From,${csvCell(filters.deadlineFrom)}`);
  }
  if (filters.deadlineTo) {
    filterLines.push(`Deadline To,${csvCell(filters.deadlineTo)}`);
  }

  const header = [
    "Ticket Number",
    "Subject",
    "Priority",
    "Assigned Agent",
    "First Response Deadline",
    "Resolution Deadline",
    "SLA Status",
  ];
  const dataRows = rows.map(({ ticket, liveStatus }) =>
    [
      ticket.ticketNumber,
      ticket.title,
      ticket.priority,
      ticket.assignedToName ?? "Unassigned",
      // TicketResponse exposes no first-response deadline; leave blank rather
      // than duplicating the resolution deadline.
      "",
      isoOrEmpty(ticket.slaDueAt),
      liveStatus,
    ]
      .map((cell) => csvCell(cell))
      .join(","),
  );

  const sections = [
    ...(filterLines.length > 0
      ? ["Filters", ...filterLines, ""]
      : []),
    header.join(","),
    ...dataRows,
  ];
  return sections.join("\n");
}

export function hasActiveSlaFilters(filters: SlaFilters): boolean {
  return Boolean(
    filters.priority ||
      filters.assignedToId ||
      filters.slaStatus ||
      filters.deadlineFrom ||
      filters.deadlineTo,
  );
}
