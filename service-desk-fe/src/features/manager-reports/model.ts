import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type TicketPriority,
  type TicketStatus,
} from "@/constants/ticket";
import {
  buildVolumeSeries,
  filterTicketsByDateRange,
  formatDurationHours,
  type ManagerDateRange,
} from "@/features/manager-dashboard/model";
import type {
  AgentPerformanceDto,
  SlaComplianceDto,
  StatusCountDto,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

export type ReportType =
  | "volume"
  | "resolution"
  | "agent-performance"
  | "sla-compliance"
  | "priority";

export const REPORT_TYPES: readonly {
  value: ReportType;
  label: string;
  description: string;
}[] = [
  {
    value: "volume",
    label: "Ticket Volume",
    description: "Ticket creation volume over the selected period.",
  },
  {
    value: "resolution",
    label: "Ticket Resolution",
    description: "Resolution counts, average duration and SLA outcomes.",
  },
  {
    value: "agent-performance",
    label: "Agent Performance",
    description: "Workload, resolutions and overdue tickets per agent.",
  },
  {
    value: "sla-compliance",
    label: "SLA Compliance",
    description: "Response and resolution SLA performance.",
  },
  {
    value: "priority",
    label: "Ticket Priority",
    description: "Ticket distribution across priority levels.",
  },
];

export function isReportType(value: string | null | undefined): value is ReportType {
  return REPORT_TYPES.some((item) => item.value === value);
}

export interface ReportFilters {
  from: string;
  to: string;
  agentId: string;
  categoryId: string;
  priority: string;
}

export const EMPTY_REPORT_FILTERS: ReportFilters = {
  from: "",
  to: "",
  agentId: "",
  categoryId: "",
  priority: "",
};

export interface ReportSnapshot {
  statusCounts?: readonly StatusCountDto[];
  agentPerformance?: readonly AgentPerformanceDto[];
  slaCompliance?: SlaComplianceDto;
}

export type ReportRow = Record<string, string | number>;

export interface ReportKpi {
  key: string;
  label: string;
  value: string;
}

export interface ReportChartSeries {
  key: string;
  label: string;
  color: string;
}

export interface ReportChart {
  kind: "bar" | "line" | "pie";
  ariaLabel: string;
  xKey: string;
  data: ReportRow[];
  series: ReportChartSeries[];
}

export interface ReportTable {
  caption: string;
  columns: Array<{ key: string; label: string; align?: "right" }>;
  rows: ReportRow[];
}

export interface ReportView {
  type: ReportType;
  title: string;
  description: string;
  kpis: ReportKpi[];
  chart: ReportChart;
  table: ReportTable;
}

export interface BuildReportInput {
  type: ReportType;
  /** Tickets already narrowed by filters. */
  tickets: readonly TicketResponse[];
  roster: readonly UserDetailResponse[];
  range: ManagerDateRange;
  filters: ReportFilters;
  now?: Date;
  snapshot?: ReportSnapshot;
}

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

const HOUR_MS = 60 * 60 * 1000;

const REPORT_PRIORITY_ORDER: readonly TicketPriority[] = [...TICKET_PRIORITIES]
  .reverse();

function isActive(ticket: TicketResponse): boolean {
  return ACTIVE_STATUSES.has(ticket.status);
}

function isResolved(ticket: TicketResponse): boolean {
  return RESOLVED_STATUSES.has(ticket.status);
}

export function hasActiveReportFilters(filters: ReportFilters): boolean {
  return Boolean(
    filters.from ||
      filters.to ||
      filters.agentId ||
      filters.categoryId ||
      filters.priority,
  );
}

export function filterReportTickets(
  tickets: readonly TicketResponse[],
  filters: ReportFilters,
): TicketResponse[] {
  const inRange = filterTicketsByDateRange(tickets, {
    from: filters.from,
    to: filters.to,
  });

  return inRange.filter((ticket) => {
    if (filters.agentId === "unassigned") {
      if (ticket.assignedToId !== null) return false;
    } else if (filters.agentId) {
      const agentId = Number(filters.agentId);
      if (!Number.isFinite(agentId) || ticket.assignedToId !== agentId) {
        return false;
      }
    }

    if (filters.categoryId) {
      const categoryId = Number(filters.categoryId);
      if (!Number.isFinite(categoryId) || ticket.categoryId !== categoryId) {
        return false;
      }
    }

    if (filters.priority && ticket.priority !== filters.priority) {
      return false;
    }

    return true;
  });
}

export function buildReportCategoryOptions(
  tickets: readonly TicketResponse[],
): Array<{ value: string; label: string }> {
  const seen = new Map<number, string>();
  for (const ticket of tickets) {
    if (ticket.categoryId === null) continue;
    if (!seen.has(ticket.categoryId)) {
      seen.set(
        ticket.categoryId,
        ticket.categoryName ?? `Category ${ticket.categoryId}`,
      );
    }
  }
  return [...seen.entries()].map(([id, label]) => ({
    value: String(id),
    label,
  }));
}

interface AgentRowInternal {
  agentId: number;
  agentName: string;
  active: number;
  resolved: number;
  overdue: number;
  breached: number;
  resolutionHours: number[];
}

function isResolutionMet(ticket: TicketResponse, now: Date): boolean {
  return (
    isResolved(ticket) &&
    ticket.resolvedAt !== null &&
    !Number.isNaN(Date.parse(ticket.resolvedAt)) &&
    !isResolutionBreached(ticket, now)
  );
}

/**
 * Aggregates tickets per roster agent. Non-roster assignees are ignored to
 * match the manager workload view; every roster agent gets a row, including
 * agents with zero tickets.
 */
function buildAgentRows(
  tickets: readonly TicketResponse[],
  roster: readonly UserDetailResponse[],
  now: Date,
): AgentRowInternal[] {
  const seed = new Map<number, string>();
  for (const agent of roster) seed.set(agent.id, agent.fullName);

  const rows = new Map<number, AgentRowInternal>();
  for (const [agentId, agentName] of seed) {
    rows.set(agentId, {
      agentId,
      agentName,
      active: 0,
      resolved: 0,
      overdue: 0,
      breached: 0,
      resolutionHours: [],
    });
  }

  for (const ticket of tickets) {
    if (ticket.assignedToId === null) continue;
    const row = rows.get(ticket.assignedToId);
    if (!row) continue;

    if (isActive(ticket)) row.active += 1;
    if (isResolved(ticket)) row.resolved += 1;
    if (isActive(ticket) && isOverdue(ticket, now)) row.overdue += 1;
    if (isResolutionBreached(ticket, now)) row.breached += 1;

    if (isResolved(ticket) && ticket.resolvedAt) {
      const created = Date.parse(ticket.createdAt);
      const resolved = Date.parse(ticket.resolvedAt);
      if (!Number.isNaN(created) && !Number.isNaN(resolved)) {
        row.resolutionHours.push(Math.max(0, resolved - created) / HOUR_MS);
      }
    }
  }

  return [...rows.values()].sort((left, right) =>
    left.agentName.localeCompare(right.agentName),
  );
}

function isOverdue(ticket: TicketResponse, now: Date): boolean {
  if (!isActive(ticket) || !ticket.slaDueAt) return false;
  const due = Date.parse(ticket.slaDueAt);
  return !Number.isNaN(due) && due < now.getTime();
}

/**
 * Whether a ticket breached its resolution SLA, using only fields exposed by
 * TicketResponse (there is no first-response timestamp on the DTO).
 */
export function isResolutionBreached(
  ticket: TicketResponse,
  now: Date,
): boolean {
  if (
    ticket.status === "CANCELLED" ||
    (ticket.slaStatus as string | null) === "N/A" ||
    !ticket.slaDueAt
  ) {
    return false;
  }

  const due = Date.parse(ticket.slaDueAt);
  if (Number.isNaN(due)) return false;

  if (ticket.status === "RESOLVED" || ticket.status === "CLOSED") {
    const end = ticket.resolvedAt
      ? Date.parse(ticket.resolvedAt)
      : now.getTime();
    return !Number.isNaN(end) && end > due;
  }

  if (isActive(ticket)) {
    return due < now.getTime();
  }

  return false;
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function volumeView(input: BuildReportInput): ReportView {
  const { tickets, range, snapshot } = input;
  const useSnapshot =
    !hasActiveReportFilters(input.filters) && snapshot?.statusCounts;

  let total = tickets.length;
  let active = tickets.filter(isActive).length;
  let resolved = tickets.filter(isResolved).length;

  if (useSnapshot && snapshot?.statusCounts) {
    total = snapshot.statusCounts.reduce((sum, row) => sum + row.count, 0);
    active = snapshot.statusCounts
      .filter((row) => ACTIVE_STATUSES.has(row.status))
      .reduce((sum, row) => sum + row.count, 0);
    resolved = snapshot.statusCounts
      .filter((row) => RESOLVED_STATUSES.has(row.status))
      .reduce((sum, row) => sum + row.count, 0);
  }

  const unassigned = tickets.filter(
    (ticket) => isActive(ticket) && ticket.assignedToId === null,
  ).length;

  const series = buildVolumeSeries(tickets, range);

  return {
    type: "volume",
    title: "Ticket Volume Report",
    description: "Ticket creation volume over the selected period.",
    kpis: [
      { key: "total", label: "Total Tickets", value: String(total) },
      { key: "active", label: "Active Tickets", value: String(active) },
      { key: "resolved", label: "Resolved Tickets", value: String(resolved) },
      { key: "unassigned", label: "Unassigned Active", value: String(unassigned) },
    ],
    chart: {
      kind: "line",
      ariaLabel: "Line chart of ticket volume over time",
      xKey: "label",
      data: series.map((point) => ({ label: point.label, count: point.count })),
      series: [{ key: "count", label: "Tickets", color: "#6366f1" }],
    },
    table: {
      caption: "Ticket volume by day",
      columns: [
        { key: "label", label: "Day" },
        { key: "count", label: "Tickets", align: "right" },
      ],
      rows: series.map((point) => ({
        label: point.label,
        count: point.count,
      })),
    },
  };
}

function priorityView(input: BuildReportInput): ReportView {
  const { tickets } = input;
  const total = tickets.length;

  const rows = REPORT_PRIORITY_ORDER.map((priority) => {
    const matches = tickets.filter((ticket) => ticket.priority === priority);
    return {
      priority,
      label: TICKET_PRIORITY_META[priority].label,
      count: matches.length,
      share: total === 0 ? 0 : Math.round((matches.length / total) * 100),
      open: matches.filter(isActive).length,
      resolved: matches.filter(isResolved).length,
    };
  });

  const countFor = (priority: TicketPriority) =>
    rows.find((row) => row.priority === priority)?.count ?? 0;

  return {
    type: "priority",
    title: "Ticket Priority Report",
    description: "Ticket distribution across priority levels.",
    kpis: [
      { key: "total", label: "Total Tickets", value: String(total) },
      {
        key: "critical",
        label: "Critical Tickets",
        value: String(countFor("CRITICAL")),
      },
      { key: "high", label: "High Tickets", value: String(countFor("HIGH")) },
      {
        key: "unassigned",
        label: "Unassigned Tickets",
        value: String(tickets.filter((ticket) => ticket.assignedToId === null).length),
      },
    ],
    chart: {
      kind: "pie",
      ariaLabel: "Pie chart of tickets by priority",
      xKey: "label",
      data: rows.map((row) => ({
        priority: row.priority,
        label: row.label,
        count: row.count,
      })),
      series: [{ key: "count", label: "Tickets", color: "#3b82f6" }],
    },
    table: {
      caption: "Ticket priority breakdown",
      columns: [
        { key: "priority", label: "Priority" },
        { key: "label", label: "Priority Label" },
        { key: "count", label: "Tickets", align: "right" },
        { key: "share", label: "Share (%)", align: "right" },
        { key: "open", label: "Active", align: "right" },
        { key: "resolved", label: "Resolved", align: "right" },
      ],
      rows,
    },
  };
}

function resolutionView(input: BuildReportInput): ReportView {
  const { tickets, roster } = input;
  const now = input.now ?? new Date();

  const allRows = buildAgentRows(tickets, roster, now);
  const agentRows = allRows
    .filter((row) => row.resolutionHours.length > 0)
    .map((row) => {
      const resolvedBreached = tickets.filter(
        (ticket) =>
          ticket.assignedToId === row.agentId &&
          isResolved(ticket) &&
          isResolutionBreached(ticket, now),
      ).length;
      return {
        agentId: row.agentId,
        agentName: row.agentName,
        resolved: row.resolutionHours.length,
        avgResolution: formatDurationHours(average(row.resolutionHours)),
        avgHours: average(row.resolutionHours) ?? 0,
        breached: resolvedBreached,
      };
    });

  // Scope KPIs to the roster agent rows shown in the table/chart so totals
  // never include resolved tickets assigned to non-roster users.
  const resolvedTotal = agentRows.reduce((sum, row) => sum + row.resolved, 0);
  const breached = agentRows.reduce((sum, row) => sum + row.breached, 0);
  const withinSla = resolvedTotal - breached;
  const avgResolution = average(
    allRows.flatMap((row) => row.resolutionHours),
  );

  return {
    type: "resolution",
    title: "Ticket Resolution Report",
    description: "Resolution counts, average duration and SLA outcomes.",
    kpis: [
      {
        key: "resolved",
        label: "Resolved Tickets",
        value: String(resolvedTotal),
      },
      {
        key: "avgResolution",
        label: "Average Resolution Time",
        value: formatDurationHours(avgResolution),
      },
      {
        key: "withinSla",
        label: "Within SLA",
        value: String(withinSla),
      },
      {
        key: "breached",
        label: "Resolution SLA Breaches",
        value: String(breached),
      },
    ],
    chart: {
      kind: "bar",
      ariaLabel: "Bar chart of average resolution time by agent",
      xKey: "label",
      data: agentRows.map((row) => ({
        label: row.agentName,
        hours: Math.round(row.avgHours * 100) / 100,
      })),
      series: [{ key: "hours", label: "Avg hours", color: "#f97316" }],
    },
    table: {
      caption: "Resolution report by agent",
      columns: [
        { key: "agentName", label: "Agent" },
        { key: "resolved", label: "Resolved", align: "right" },
        { key: "avgResolution", label: "Avg Resolution Time", align: "right" },
        { key: "breached", label: "Breached", align: "right" },
      ],
      rows: agentRows.map((row) => ({
        agentId: row.agentId,
        agentName: row.agentName,
        resolved: row.resolved,
        avgResolution: row.avgResolution,
        breached: row.breached,
      })),
    },
  };
}

function agentPerformanceView(input: BuildReportInput): ReportView {
  const { tickets, roster, snapshot, filters } = input;
  const now = input.now ?? new Date();
  const rows = buildAgentRows(tickets, roster, now);

  const snapshotRows =
    !hasActiveReportFilters(filters) && snapshot?.agentPerformance;

  if (snapshotRows) {
    const byId = new Map(
      snapshot.agentPerformance?.map((row) => [row.agentId, row]) ?? [],
    );
    for (const row of rows) {
      const apiRow = byId.get(row.agentId);
      if (!apiRow) continue;
      row.active = apiRow.activeTickets;
      row.resolved = apiRow.resolvedTickets;
      row.overdue = apiRow.overdueTickets;
    }
  }

  const tableRows: ReportRow[] = rows.map((row) => ({
    agentId: row.agentId,
    agentName: row.agentName,
    active: row.active,
    resolved: row.resolved,
    overdue: row.overdue,
    avgResolution: formatDurationHours(average(row.resolutionHours)),
    breached: row.breached,
  }));

  const totalActive = rows.reduce((sum, row) => sum + row.active, 0);
  const totalResolved = rows.reduce((sum, row) => sum + row.resolved, 0);
  const totalOverdue = rows.reduce((sum, row) => sum + row.overdue, 0);

  return {
    type: "agent-performance",
    title: "Agent Performance Report",
    description: "Workload, resolutions and overdue tickets per agent.",
    kpis: [
      { key: "active", label: "Active Tickets", value: String(totalActive) },
      { key: "resolved", label: "Resolved Tickets", value: String(totalResolved) },
      { key: "overdue", label: "Overdue Tickets", value: String(totalOverdue) },
      { key: "agents", label: "Roster Agents", value: String(rows.length) },
    ],
    chart: {
      kind: "bar",
      ariaLabel: "Bar chart of active, resolved and overdue tickets per agent",
      xKey: "label",
      data: rows.map((row) => ({
        label: row.agentName,
        active: row.active,
        resolved: row.resolved,
        overdue: row.overdue,
      })),
      series: [
        { key: "active", label: "Active", color: "#14b8a6" },
        { key: "resolved", label: "Resolved", color: "#22c55e" },
        { key: "overdue", label: "Overdue", color: "#ef4444" },
      ],
    },
    table: {
      caption: "Agent performance report",
      columns: [
        { key: "agentName", label: "Agent" },
        { key: "active", label: "Active", align: "right" },
        { key: "resolved", label: "Resolved", align: "right" },
        { key: "overdue", label: "Overdue", align: "right" },
        { key: "avgResolution", label: "Avg Resolution Time", align: "right" },
        { key: "breached", label: "SLA Breached", align: "right" },
      ],
      rows: tableRows,
    },
  };
}

function slaComplianceView(input: BuildReportInput): ReportView {
  const { tickets, snapshot, filters } = input;
  const now = input.now ?? new Date();
  const hasSnapshot =
    !hasActiveReportFilters(filters) && snapshot?.slaCompliance !== undefined;

  let responseMet: string;
  let responseBreached: string;
  let responseRate: string;
  let resolutionMet: string;
  let resolutionBreached: string;
  let resolutionRate: string;
  let chartRows: ReportRow[];

  if (hasSnapshot && snapshot?.slaCompliance) {
    const compliance = snapshot.slaCompliance;
    responseMet = String(compliance.responseMetCount);
    responseBreached = String(compliance.responseBreachedCount);
    responseRate = `${compliance.responseComplianceRate}%`;
    resolutionMet = String(compliance.resolutionMetCount);
    resolutionBreached = String(compliance.resolutionBreachedCount);
    resolutionRate = `${compliance.resolutionComplianceRate}%`;
    chartRows = [
      {
        label: "Response",
        met: compliance.responseMetCount,
        breached: compliance.responseBreachedCount,
      },
      {
        label: "Resolution",
        met: compliance.resolutionMetCount,
        breached: compliance.resolutionBreachedCount,
      },
    ];
  } else {
    // Mirrors backend SlaComplianceProjection: met requires a resolution
    // timestamp and no breach; open tickets only count once past due; so
    // in-flight tickets are excluded from the denominator.
    const metCount = tickets.filter((ticket) =>
      isResolutionMet(ticket, now),
    ).length;
    const breachedCount = tickets.filter((ticket) =>
      isResolutionBreached(ticket, now),
    ).length;
    const evaluated = metCount + breachedCount;
    const rate =
      evaluated === 0
        ? null
        : Math.round((metCount / evaluated) * 10000) / 100;

    responseMet = "—";
    responseBreached = "—";
    responseRate = "—";
    resolutionMet = String(metCount);
    resolutionBreached = String(breachedCount);
    resolutionRate = rate === null ? "—" : `${rate}%`;
    chartRows = [
      { label: "Resolution", met: metCount, breached: breachedCount },
    ];
  }

  return {
    type: "sla-compliance",
    title: "SLA Compliance Report",
    description: "Response and resolution SLA performance.",
    kpis: [
      { key: "responseRate", label: "Response Compliance", value: responseRate },
      {
        key: "resolutionRate",
        label: "Resolution Compliance",
        value: resolutionRate,
      },
      {
        key: "responseBreaches",
        label: "Response SLA Breaches",
        value: responseBreached,
      },
      {
        key: "resolutionBreaches",
        label: "Resolution SLA Breaches",
        value: resolutionBreached,
      },
    ],
    chart: {
      kind: "bar",
      ariaLabel: "Bar chart of met versus breached SLA tickets",
      xKey: "label",
      data: chartRows,
      series: [
        { key: "met", label: "Met", color: "#22c55e" },
        { key: "breached", label: "Breached", color: "#ef4444" },
      ],
    },
    table: {
      caption: "SLA compliance report",
      columns: [
        { key: "metric", label: "SLA Scope" },
        { key: "met", label: "Met", align: "right" },
        { key: "breached", label: "Breached", align: "right" },
        { key: "rate", label: "Compliance Rate", align: "right" },
      ],
      rows: [
        {
          metric: "Response SLA",
          met: responseMet,
          breached: responseBreached,
          rate: responseRate,
        },
        {
          metric: "Resolution SLA",
          met: resolutionMet,
          breached: resolutionBreached,
          rate: resolutionRate,
        },
      ],
    },
  };
}

export function buildReport(input: BuildReportInput): ReportView {
  switch (input.type) {
    case "volume":
      return volumeView(input);
    case "priority":
      return priorityView(input);
    case "resolution":
      return resolutionView(input);
    case "agent-performance":
      return agentPerformanceView(input);
    case "sla-compliance":
      return slaComplianceView(input);
  }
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

export interface ReportCsvLabels {
  agent?: string;
  category?: string;
}

/**
 * Builds a CSV containing the report title, active filters and the current
 * table so an export always reflects what the manager is looking at.
 */
export function buildReportCsv(
  view: ReportView,
  filters: ReportFilters,
  labels: ReportCsvLabels = {},
): string {
  const lines: string[] = [
    `Report,${csvCell(view.title)}`,
  ];

  if (filters.from) lines.push(`Date From,${csvCell(filters.from)}`);
  if (filters.to) lines.push(`Date To,${csvCell(filters.to)}`);
  if (filters.agentId) {
    lines.push(`Agent,${csvCell(labels.agent ?? filters.agentId)}`);
  }
  if (filters.categoryId) {
    lines.push(`Category,${csvCell(labels.category ?? filters.categoryId)}`);
  }
  if (filters.priority) {
    const priority = filters.priority as TicketPriority;
    lines.push(
      `Priority,${csvCell(TICKET_PRIORITY_META[priority]?.label ?? filters.priority)}`,
    );
  }

  lines.push("");
  lines.push(view.table.columns.map((column) => csvCell(column.label)).join(","));
  for (const row of view.table.rows) {
    lines.push(
      view.table.columns
        .map((column) => csvCell(row[column.key] ?? ""))
        .join(","),
    );
  }

  return lines.join("\n");
}
