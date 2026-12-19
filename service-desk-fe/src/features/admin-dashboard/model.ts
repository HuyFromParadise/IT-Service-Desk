import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  TICKET_STATUSES,
  TICKET_STATUS_META,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import {
  filterTicketsByDateRange,
  type ManagerDateRange,
} from "@/features/manager-dashboard/model";
import type {
  AdminDashboardResponse,
  AuditLogResponse,
  PriorityCountDto,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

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

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const MONTH_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
});

export type AdminVolumeGranularity = "day" | "week" | "month";

export interface AdminVolumePoint {
  key: string;
  label: string;
  created: number;
  resolved: number;
}

export interface AdminSummary {
  totalUsers: number;
  activeUsers: number;
  totalDepartments: number;
  totalTickets: number;
  openTickets: number;
  resolvedTickets: number;
  overdueTickets: number;
  slaComplianceRate: number | null;
}

export interface AdminStatusRow {
  status: TicketStatus;
  label: string;
  count: number;
}

export interface AdminPriorityRow {
  priority: TicketPriority;
  label: string;
  count: number;
}

export interface AdminDepartmentRow {
  key: string;
  name: string;
  total: number;
  open: number;
  resolved: number;
}

export type AdminAlertReason = "critical" | "breached" | "unassigned";

export const ADMIN_ALERT_REASON_LABELS: Record<AdminAlertReason, string> = {
  critical: "Critical",
  breached: "SLA Breached",
  unassigned: "Unassigned",
};

export interface AdminAlertRow {
  ticket: TicketResponse;
  reasons: AdminAlertReason[];
}

export interface AdminActivityRow {
  id: number;
  user: string;
  action: string;
  entity: string;
  description: string;
  createdAt: string;
}

function isActiveTicket(ticket: TicketResponse): boolean {
  return ACTIVE_STATUSES.has(ticket.status);
}

function isResolvedTicket(ticket: TicketResponse): boolean {
  return RESOLVED_STATUSES.has(ticket.status);
}

export function hasActiveAdminRange(range: ManagerDateRange): boolean {
  return Boolean(range.from || range.to);
}

/**
 * Whether a ticket breached its resolution SLA, using only fields exposed by
 * TicketResponse (matching backend `TicketSlaRepository` semantics).
 */
function isResolutionBreached(ticket: TicketResponse, now: Date): boolean {
  if (!ticket.slaDueAt) return false;

  const due = Date.parse(ticket.slaDueAt);
  if (Number.isNaN(due)) return false;

  if (isResolvedTicket(ticket)) {
    const end = ticket.resolvedAt
      ? Date.parse(ticket.resolvedAt)
      : now.getTime();
    return !Number.isNaN(end) && end > due;
  }

  // Backend SLA rows stay open until RESOLVED/CLOSED, so any remaining
  // ticket (including CANCELLED) breaches once its resolution due date passes.
  return due < now.getTime();
}

function isResolutionMet(ticket: TicketResponse, now: Date): boolean {
  return (
    isResolvedTicket(ticket) &&
    ticket.resolvedAt !== null &&
    !Number.isNaN(Date.parse(ticket.resolvedAt)) &&
    !isResolutionBreached(ticket, now)
  );
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface SummarizeAdminInput {
  dashboard: AdminDashboardResponse;
  tickets: readonly TicketResponse[];
  users: readonly UserDetailResponse[];
  range?: ManagerDateRange;
  now?: Date;
}

export function summarizeAdminDashboard({
  dashboard,
  tickets,
  users,
  range = { from: "", to: "" },
  now = new Date(),
}: SummarizeAdminInput): AdminSummary {
  const rangeActive = hasActiveAdminRange(range);
  const scoped = filterTicketsByDateRange(tickets, range);

  let slaComplianceRate: number | null;
  if (!rangeActive) {
    const compliant =
      dashboard.slaCompliance.resolutionMetCount +
      dashboard.slaCompliance.resolutionBreachedCount;
    // The backend reports 100% when nothing has been evaluated; show a dash
    // like ranged mode instead of an empty-sample perfect score.
    slaComplianceRate =
      compliant === 0
        ? null
        : dashboard.slaCompliance.resolutionComplianceRate;
  } else {
    const met = scoped.filter((ticket) => isResolutionMet(ticket, now)).length;
    const breached = scoped.filter((ticket) =>
      isResolutionBreached(ticket, now),
    ).length;
    const evaluated = met + breached;
    slaComplianceRate =
      evaluated === 0 ? null : roundTwo((met / evaluated) * 100);
  }

  return {
    totalUsers: dashboard.totalUsers,
    activeUsers: users.filter((user) => user.status === "ACTIVE").length,
    totalDepartments: dashboard.totalDepartments,
    totalTickets: rangeActive ? scoped.length : dashboard.totalTickets,
    openTickets: scoped.filter(isActiveTicket).length,
    resolvedTickets: scoped.filter(isResolvedTicket).length,
    overdueTickets: scoped.filter((ticket) => {
      if (!isActiveTicket(ticket) || !ticket.slaDueAt) return false;
      const due = Date.parse(ticket.slaDueAt);
      return !Number.isNaN(due) && due < now.getTime();
    }).length,
    slaComplianceRate,
  };
}

export function buildAdminStatusRows(
  tickets: readonly TicketResponse[],
): AdminStatusRow[] {
  const counts = new Map<TicketStatus, number>(
    TICKET_STATUSES.map((status) => [status, 0]),
  );
  for (const ticket of tickets) {
    counts.set(ticket.status, (counts.get(ticket.status) ?? 0) + 1);
  }
  return TICKET_STATUSES.map((status) => ({
    status,
    label: TICKET_STATUS_META[status].label,
    count: counts.get(status) ?? 0,
  }));
}

export function buildAdminPriorityRows(
  tickets: readonly TicketResponse[],
  snapshot?: readonly PriorityCountDto[],
): AdminPriorityRow[] {
  const counts = new Map<TicketPriority, number>(
    TICKET_PRIORITIES.map((priority) => [priority, 0]),
  );

  if (snapshot) {
    for (const row of snapshot) {
      counts.set(row.priority, row.count);
    }
  } else {
    for (const ticket of tickets) {
      counts.set(ticket.priority, (counts.get(ticket.priority) ?? 0) + 1);
    }
  }

  return TICKET_PRIORITIES.map((priority) => ({
    priority,
    label: TICKET_PRIORITY_META[priority].label,
    count: counts.get(priority) ?? 0,
  }));
}

export function buildAdminDepartmentRows(
  tickets: readonly TicketResponse[],
): AdminDepartmentRow[] {
  const rows = new Map<string, AdminDepartmentRow>();

  for (const ticket of tickets) {
    const key =
      ticket.departmentId !== null ? String(ticket.departmentId) : "none";
    const name =
      ticket.departmentName?.trim() ||
      (ticket.departmentId !== null
        ? `Department #${ticket.departmentId}`
        : "Unassigned Department");
    const existing = rows.get(key) ?? {
      key,
      name,
      total: 0,
      open: 0,
      resolved: 0,
    };
    existing.total += 1;
    if (isActiveTicket(ticket)) existing.open += 1;
    if (isResolvedTicket(ticket)) existing.resolved += 1;
    rows.set(key, existing);
  }

  return [...rows.values()].sort(
    (left, right) =>
      right.total - left.total || left.name.localeCompare(right.name),
  );
}

function parseLocalDay(value: string, endOfDay = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setHours(23, 59, 59, 999);
  return date.getTime();
}

function startOfBucket(
  input: Date,
  granularity: AdminVolumeGranularity,
): Date {
  const date = new Date(input.getTime());
  date.setHours(0, 0, 0, 0);
  if (granularity === "week") {
    // Monday-based week.
    const offset = (date.getDay() + 6) % 7;
    date.setDate(date.getDate() - offset);
  } else if (granularity === "month") {
    date.setDate(1);
  }
  return date;
}

function nextBucket(
  input: Date,
  granularity: AdminVolumeGranularity,
): Date {
  const date = new Date(input.getTime());
  if (granularity === "day") {
    date.setDate(date.getDate() + 1);
  } else if (granularity === "week") {
    date.setDate(date.getDate() + 7);
  } else {
    date.setMonth(date.getMonth() + 1);
  }
  return date;
}

function bucketKey(date: Date, granularity: AdminVolumeGranularity): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  if (granularity === "month") return `${year}-${month}`;
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function bucketLabel(date: Date, granularity: AdminVolumeGranularity): string {
  return granularity === "month"
    ? MONTH_FORMAT.format(date)
    : DAY_FORMAT.format(date);
}

function eventLimit(granularity: AdminVolumeGranularity): number {
  if (granularity === "week") return 8;
  if (granularity === "month") return 6;
  return 14;
}

const MAX_VOLUME_BUCKETS = 180;

function countBuckets(
  from: number,
  to: number,
  granularity: AdminVolumeGranularity,
): number {
  let count = 0;
  let cursor = startOfBucket(new Date(from), granularity);
  const end = startOfBucket(new Date(to), granularity);
  while (cursor.getTime() <= end.getTime() && count <= MAX_VOLUME_BUCKETS) {
    count += 1;
    cursor = nextBucket(cursor, granularity);
  }
  return count;
}

function effectiveGranularity(
  from: number,
  to: number,
  requested: AdminVolumeGranularity,
): AdminVolumeGranularity {
  const order: AdminVolumeGranularity[] = ["day", "week", "month"];
  let index = order.indexOf(requested);
  while (index < order.length - 1) {
    if (countBuckets(from, to, order[index]) <= MAX_VOLUME_BUCKETS) break;
    index += 1;
  }
  return order[index];
}

export function buildAdminVolumeSeries(
  tickets: readonly TicketResponse[],
  range: ManagerDateRange,
  granularity: AdminVolumeGranularity = "day",
): AdminVolumePoint[] {
  const scoped = filterTicketsByDateRange(tickets, range);
  const from = range.from ? parseLocalDay(range.from) : null;
  const to = range.to ? parseLocalDay(range.to, true) : null;
  const explicit = from !== null && to !== null && from <= to;
  const effective = explicit
    ? effectiveGranularity(from as number, to as number, granularity)
    : granularity;

  const created = new Map<string, number>();
  const resolved = new Map<string, number>();
  const bucketDates = new Map<string, Date>();

  const record = (
    target: Map<string, number>,
    raw: string | null,
  ): void => {
    if (!raw) return;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return;
    const start = startOfBucket(parsed, effective);
    const key = bucketKey(start, effective);
    target.set(key, (target.get(key) ?? 0) + 1);
    if (!bucketDates.has(key)) bucketDates.set(key, start);
  };

  for (const ticket of scoped) {
    record(created, ticket.createdAt);
    if (isResolvedTicket(ticket)) record(resolved, ticket.resolvedAt);
  }

  if (explicit) {
    const points: AdminVolumePoint[] = [];
    let cursor = startOfBucket(new Date(from as number), effective);
    const end = startOfBucket(new Date(to as number), effective);
    while (cursor.getTime() <= end.getTime()) {
      const key = bucketKey(cursor, effective);
      points.push({
        key,
        label: bucketLabel(cursor, effective),
        created: created.get(key) ?? 0,
        resolved: resolved.get(key) ?? 0,
      });
      cursor = nextBucket(cursor, effective);
    }
    return points.length > MAX_VOLUME_BUCKETS
      ? points.slice(-MAX_VOLUME_BUCKETS)
      : points;
  }

  return [...bucketDates.keys()]
    .sort((left, right) => left.localeCompare(right))
    .slice(-eventLimit(effective))
    .map((key) => {
      const date = bucketDates.get(key) as Date;
      return {
        key,
        label: bucketLabel(date, effective),
        created: created.get(key) ?? 0,
        resolved: resolved.get(key) ?? 0,
      };
    });
}

export function buildAdminAlerts(
  tickets: readonly TicketResponse[],
  now: Date = new Date(),
): AdminAlertRow[] {
  const alerts: AdminAlertRow[] = [];

  for (const ticket of tickets) {
    if (!isActiveTicket(ticket)) continue;

    const reasons: AdminAlertReason[] = [];
    if (ticket.priority === "CRITICAL") reasons.push("critical");

    const due = ticket.slaDueAt ? Date.parse(ticket.slaDueAt) : Number.NaN;
    if (
      (ticket.slaStatus as string | null) !== "N/A" &&
      !Number.isNaN(due) &&
      due < now.getTime()
    ) {
      reasons.push("breached");
    }

    if (ticket.assignedToId === null) reasons.push("unassigned");

    if (reasons.length > 0) {
      alerts.push({ ticket, reasons });
    }
  }

  return alerts.sort((left, right) => {
    const countDiff = right.reasons.length - left.reasons.length;
    if (countDiff !== 0) return countDiff;

    const priorityDiff =
      PRIORITY_RANK[left.ticket.priority] -
      PRIORITY_RANK[right.ticket.priority];
    if (priorityDiff !== 0) return priorityDiff;

    const leftDue = left.ticket.slaDueAt
      ? Date.parse(left.ticket.slaDueAt)
      : Number.POSITIVE_INFINITY;
    const rightDue = right.ticket.slaDueAt
      ? Date.parse(right.ticket.slaDueAt)
      : Number.POSITIVE_INFINITY;
    if (leftDue !== rightDue) return leftDue - rightDue;
    return left.ticket.id - right.ticket.id;
  });
}

function humanizeAction(value: string): string {
  return value
    .split("_")
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === "sla") return "SLA";
      if (lower === "id") return "ID";
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function describeAuditLog(log: AuditLogResponse): string {
  if (log.oldValue && log.newValue) {
    return `${log.oldValue} → ${log.newValue}`;
  }
  return log.newValue ?? log.oldValue ?? "—";
}

export function buildAdminActivityRows(
  logs: readonly AuditLogResponse[],
  users: readonly UserDetailResponse[],
): AdminActivityRow[] {
  const names = new Map(users.map((user) => [user.id, user.fullName]));

  return [...logs]
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
        right.id - left.id,
    )
    .map((log) => ({
      id: log.id,
      user:
        log.userId === null
          ? "System"
          : names.get(log.userId) ?? `User #${log.userId}`,
      action: humanizeAction(log.action),
      entity:
        log.entityId === null
          ? log.entityType
          : `${log.entityType} #${log.entityId}`,
      description: describeAuditLog(log),
      createdAt: log.createdAt,
    }));
}

function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  // Prevent spreadsheet formula evaluation for exported text cells.
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(...cells: Array<string | number | null | undefined>): string {
  return cells.map(csvCell).join(",");
}

export interface AdminDashboardCsvInput {
  range: ManagerDateRange;
  summary: AdminSummary;
  statusRows: readonly AdminStatusRow[];
  priorityRows: readonly AdminPriorityRow[];
  departmentRows: readonly AdminDepartmentRow[];
  alerts: readonly AdminAlertRow[];
  activities: readonly AdminActivityRow[];
}

export function buildAdminDashboardCsv({
  range,
  summary,
  statusRows,
  priorityRows,
  departmentRows,
  alerts,
  activities,
}: AdminDashboardCsvInput): string {
  const lines: string[] = [csvRow("Report", "Admin Dashboard")];
  if (range.from) lines.push(csvRow("Date From", range.from));
  if (range.to) lines.push(csvRow("Date To", range.to));
  if (!hasActiveAdminRange(range)) lines.push(csvRow("Date Range", "All time"));

  lines.push("", "Summary", csvRow("Metric", "Value"));
  const summaryRows: Array<[string, string | number]> = [
    ["Total Users", summary.totalUsers],
    ["Active Users", summary.activeUsers],
    ["Total Departments", summary.totalDepartments],
    ["Total Tickets", summary.totalTickets],
    ["Open Tickets", summary.openTickets],
    ["Resolved Tickets", summary.resolvedTickets],
    ["Overdue Tickets", summary.overdueTickets],
    [
      "SLA Compliance Rate",
      summary.slaComplianceRate === null
        ? "—"
        : `${summary.slaComplianceRate}%`,
    ],
  ];
  for (const [label, value] of summaryRows) lines.push(csvRow(label, value));

  lines.push(
    "",
    "Tickets by Status",
    csvRow("Status", "Tickets"),
    ...statusRows.map((row) => csvRow(row.label, row.count)),
    "",
    "Tickets by Priority",
    csvRow("Priority", "Tickets"),
    ...priorityRows.map((row) => csvRow(row.label, row.count)),
    "",
    "Tickets by Department",
    csvRow("Department", "Total", "Open", "Resolved"),
    ...departmentRows.map((row) =>
      csvRow(row.name, row.total, row.open, row.resolved),
    ),
    "",
    "Critical Alerts",
    csvRow(
      "Ticket Number",
      "Subject",
      "Priority",
      "Status",
      "Assigned Agent",
      "SLA Deadline",
      "Reasons",
    ),
    ...alerts.map(({ ticket, reasons }) =>
      csvRow(
        ticket.ticketNumber,
        ticket.title,
        TICKET_PRIORITY_META[ticket.priority].label,
        TICKET_STATUS_META[ticket.status].label,
        ticket.assignedToName ?? "Unassigned",
        ticket.slaDueAt ?? "",
        reasons.map((reason) => ADMIN_ALERT_REASON_LABELS[reason]).join("; "),
      ),
    ),
    "",
    "Recent Activities",
    csvRow("User", "Action", "Entity", "Description", "Date and Time"),
    ...activities.map((row) =>
      csvRow(
        row.user,
        row.action,
        row.entity,
        row.description,
        row.createdAt,
      ),
    ),
  );

  return lines.join("\n");
}
