import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import type { TicketResponse } from "@/types/api";

const HOUR_MS = 60 * 60 * 1000;
const AT_RISK_WINDOW_MS = 2 * HOUR_MS;

const ACTIVE_STATUSES: ReadonlySet<TicketStatus> = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
]);

const RESOLVED_STATUSES: ReadonlySet<TicketStatus> = new Set([
  "RESOLVED",
  "CLOSED",
]);

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

export interface ManagerDateRange {
  from: string;
  to: string;
}

export interface ManagerSummary {
  totalTickets: number;
  newTickets: number;
  unassignedTickets: number;
  inProgressTickets: number;
  waitingForEmployeeTickets: number;
  resolvedTickets: number;
  overdueTickets: number;
  slaComplianceRate: number | null;
}

export interface VolumePoint {
  key: string;
  label: string;
  count: number;
}

export interface AgentPerformanceRow {
  agentId: number;
  agentName: string;
  assignedTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  overdueTickets: number;
  averageResolutionHours: number | null;
}

export type SlaBucketKey = "ON_TRACK" | "AT_RISK" | "BREACHED" | "NO_SLA";

export interface SlaBucketRow {
  key: SlaBucketKey;
  label: string;
  count: number;
}

const SLA_BUCKETS: readonly { key: SlaBucketKey; label: string }[] = [
  { key: "ON_TRACK", label: "On Track" },
  { key: "AT_RISK", label: "At Risk" },
  { key: "BREACHED", label: "Breached" },
  { key: "NO_SLA", label: "No SLA" },
];

function isValidDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function dayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDay(value: string, endOfDay = false): number | null {
  if (!isValidDay(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) {
    date.setHours(23, 59, 59, 999);
  }
  return date.getTime();
}

export function isActiveTicket(ticket: TicketResponse): boolean {
  return ACTIVE_STATUSES.has(ticket.status);
}

export function isOverdueTicket(
  ticket: TicketResponse,
  now: Date = new Date(),
): boolean {
  if (!isActiveTicket(ticket) || !ticket.slaDueAt) return false;
  return Date.parse(ticket.slaDueAt) < now.getTime();
}

export function filterTicketsByDateRange(
  tickets: readonly TicketResponse[],
  range: ManagerDateRange,
): TicketResponse[] {
  const from = range.from ? parseLocalDay(range.from) : null;
  const to = range.to ? parseLocalDay(range.to, true) : null;

  if (from === null && to === null) return [...tickets];

  return tickets.filter((ticket) => {
    const created = Date.parse(ticket.createdAt);
    if (Number.isNaN(created)) return false;
    if (from !== null && created < from) return false;
    if (to !== null && created > to) return false;
    return true;
  });
}

export function countTicketsByManagerStatus(
  tickets: readonly TicketResponse[],
): Record<TicketStatus, number> {
  const counts = Object.fromEntries(
    TICKET_STATUSES.map((status) => [status, 0]),
  ) as Record<TicketStatus, number>;

  for (const ticket of tickets) {
    counts[ticket.status] += 1;
  }
  return counts;
}

export function countTicketsByManagerPriority(
  tickets: readonly TicketResponse[],
): Record<TicketPriority, number> {
  const counts = Object.fromEntries(
    TICKET_PRIORITIES.map((priority) => [priority, 0]),
  ) as Record<TicketPriority, number>;

  for (const ticket of tickets) {
    counts[ticket.priority] += 1;
  }
  return counts;
}

export function isSlaMetTicket(
  ticket: TicketResponse,
  now: Date = new Date(),
): boolean | null {
  if (ticket.status === "CANCELLED" || (ticket.slaStatus as string | null) === "N/A") {
    return null;
  }
  if (!ticket.slaDueAt) return null;

  const due = Date.parse(ticket.slaDueAt);
  if (Number.isNaN(due)) return null;

  if (RESOLVED_STATUSES.has(ticket.status) && ticket.resolvedAt) {
    const resolved = Date.parse(ticket.resolvedAt);
    if (!Number.isNaN(resolved)) return resolved <= due;
  }

  if (ticket.slaStatus === "BREACHED") return false;
  return due >= now.getTime();
}

export function summarizeManagerTickets(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): ManagerSummary {
  const statuses = countTicketsByManagerStatus(tickets);
  let evaluated = 0;
  let met = 0;

  for (const ticket of tickets) {
    const result = isSlaMetTicket(ticket, now);
    if (result === null) continue;
    evaluated += 1;
    if (result) met += 1;
  }

  return {
    totalTickets: tickets.length,
    newTickets: statuses.NEW,
    unassignedTickets: tickets.filter(
      (ticket) => isActiveTicket(ticket) && ticket.assignedToId === null,
    ).length,
    inProgressTickets: statuses.IN_PROGRESS,
    waitingForEmployeeTickets: statuses.WAITING_FOR_EMPLOYEE,
    resolvedTickets:
      statuses.RESOLVED + statuses.CLOSED,
    overdueTickets: tickets.filter((ticket) =>
      isOverdueTicket(ticket, now),
    ).length,
    slaComplianceRate:
      evaluated === 0 ? null : Math.round((met / evaluated) * 100),
  };
}

export function buildVolumeSeries(
  tickets: readonly TicketResponse[],
  range: ManagerDateRange,
): VolumePoint[] {
  const from = range.from ? parseLocalDay(range.from) : null;
  const to = range.to ? parseLocalDay(range.to, true) : null;

  if (from !== null && to !== null && from <= to) {
    const counts = new Map<string, number>();
    for (const ticket of tickets) {
      const created = Date.parse(ticket.createdAt);
      if (Number.isNaN(created) || created < from || created > to) continue;
      const key = dayKey(new Date(created));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const points: VolumePoint[] = [];
    const cursor = new Date(from);
    const end = new Date(to);
    cursor.setHours(0, 0, 0, 0);
    end.setHours(0, 0, 0, 0);
    while (cursor.getTime() <= end.getTime()) {
      const key = dayKey(cursor);
      points.push({
        key,
        label: DAY_FORMAT.format(cursor),
        count: counts.get(key) ?? 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return points;
  }

  const counts = new Map<string, number>();
  for (const ticket of tickets) {
    const created = Date.parse(ticket.createdAt);
    if (Number.isNaN(created)) continue;
    const key = dayKey(new Date(created));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-14)
    .map(([key, count]) => {
      const [year, month, day] = key.split("-").map(Number);
      return {
        key,
        label: DAY_FORMAT.format(new Date(year, month - 1, day)),
        count,
      };
    });
}

export function formatDurationHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "—";
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export function buildAgentPerformance(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AgentPerformanceRow[] {
  interface MutableRow {
    agentId: number;
    agentName: string;
    assignedTickets: number;
    inProgressTickets: number;
    resolvedTickets: number;
    overdueTickets: number;
    resolutionHours: number[];
  }

  const rows = new Map<number, MutableRow>();

  for (const ticket of tickets) {
    if (ticket.assignedToId === null) continue;
    const agentId = ticket.assignedToId;
    const existing = rows.get(agentId) ?? {
      agentId,
      agentName: ticket.assignedToName ?? `Agent ${agentId}`,
      assignedTickets: 0,
      inProgressTickets: 0,
      resolvedTickets: 0,
      overdueTickets: 0,
      resolutionHours: [],
    };

    if (isActiveTicket(ticket)) {
      existing.assignedTickets += 1;
    }
    if (ticket.status === "IN_PROGRESS") {
      existing.inProgressTickets += 1;
    }
    if (RESOLVED_STATUSES.has(ticket.status)) {
      existing.resolvedTickets += 1;
    }
    if (isOverdueTicket(ticket, now)) {
      existing.overdueTickets += 1;
    }
    if (RESOLVED_STATUSES.has(ticket.status) && ticket.resolvedAt) {
      const created = Date.parse(ticket.createdAt);
      const resolved = Date.parse(ticket.resolvedAt);
      if (!Number.isNaN(created) && !Number.isNaN(resolved)) {
        existing.resolutionHours.push(Math.max(0, resolved - created) / HOUR_MS);
      }
    }

    rows.set(agentId, existing);
  }

  return [...rows.values()]
    .map((row) => ({
      agentId: row.agentId,
      agentName: row.agentName,
      assignedTickets: row.assignedTickets,
      inProgressTickets: row.inProgressTickets,
      resolvedTickets: row.resolvedTickets,
      overdueTickets: row.overdueTickets,
      averageResolutionHours:
        row.resolutionHours.length === 0
          ? null
          : row.resolutionHours.reduce((sum, value) => sum + value, 0) /
            row.resolutionHours.length,
    }))
    .sort((left, right) => left.agentName.localeCompare(right.agentName));
}

export function getSlaBucket(
  ticket: TicketResponse,
  now: Date = new Date(),
): SlaBucketKey {
  if (ticket.status === "CANCELLED" || (ticket.slaStatus as string | null) === "N/A") {
    return "NO_SLA";
  }
  if (!ticket.slaDueAt && !ticket.slaStatus) return "NO_SLA";
  if (ticket.slaStatus === "BREACHED") return "BREACHED";

  const due = ticket.slaDueAt ? Date.parse(ticket.slaDueAt) : Number.NaN;

  if (
    RESOLVED_STATUSES.has(ticket.status) &&
    ticket.resolvedAt &&
    !Number.isNaN(due)
  ) {
    const resolved = Date.parse(ticket.resolvedAt);
    if (!Number.isNaN(resolved) && resolved > due) return "BREACHED";
  }

  if (!ticket.slaDueAt) {
    return ticket.slaStatus === "AT_RISK" ? "AT_RISK" : "NO_SLA";
  }
  if (Number.isNaN(due)) return "NO_SLA";

  if (isActiveTicket(ticket) && due < now.getTime()) return "BREACHED";
  if (ticket.slaStatus === "AT_RISK") return "AT_RISK";
  if (isActiveTicket(ticket)) {
    const remaining = due - now.getTime();
    if (remaining >= 0 && remaining <= AT_RISK_WINDOW_MS) return "AT_RISK";
  }
  return "ON_TRACK";
}

export function buildSlaBuckets(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): SlaBucketRow[] {
  const counts = new Map<SlaBucketKey, number>(
    SLA_BUCKETS.map((bucket) => [bucket.key, 0]),
  );

  for (const ticket of tickets) {
    const bucket = getSlaBucket(ticket, now);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }

  return SLA_BUCKETS.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    count: counts.get(bucket.key) ?? 0,
  }));
}

function csvCell(value: string | null | undefined): string {
  let text = value ?? "";
  // Prevent Excel-compatible applications from evaluating exported text as a
  // formula, including values prefixed with whitespace/control characters.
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

export function buildTicketsCsv(tickets: readonly TicketResponse[]): string {
  const header = [
    "Ticket Number",
    "Subject",
    "Priority",
    "Status",
    "Category",
    "Department",
    "Created By",
    "Assigned Agent",
    "Created At",
    "SLA Deadline",
    "Resolved At",
  ];

  const rows = tickets.map((ticket) =>
    [
      ticket.ticketNumber,
      ticket.title,
      ticket.priority,
      ticket.status,
      ticket.categoryName ?? "—",
      ticket.departmentName ?? "—",
      ticket.createdByName ?? "—",
      ticket.assignedToName ?? "Unassigned",
      isoOrEmpty(ticket.createdAt),
      isoOrEmpty(ticket.slaDueAt),
      isoOrEmpty(ticket.resolvedAt),
    ]
      .map((cell) => csvCell(cell))
      .join(","),
  );

  return [header.join(","), ...rows].join("\n");
}
