import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_META,
  type BadgeTone,
  type SlaStatusValue,
} from "@/constants/ticket";
import { toApiError } from "@/lib/api-error";
import type {
  SlaPolicyRequest,
  SlaPolicyResponse,
  SortDirection,
  TicketPriority,
  TicketResponse,
} from "@/types/api";

/**
 * The backend `SlaPolicy` entity and `SlaPolicyRequest` DTO only persist name,
 * priority, first response minutes, resolution minutes and active state.
 * Calendar / working-hours settings are fixed in `SlaDeadlineCalculator`:
 * Asia/Ho_Chi_Minh business hours 08:30-17:30, Monday-Friday, with these
 * holidays, and CRITICAL tickets run 24/7. The form shows these read-only so
 * admins can see the actual policy while the backend gap remains open.
 */
export const SLA_FIXED_POLICY_DEFAULTS = {
  descriptionNote:
    "Not available — the backend SLA policy API does not store descriptions.",
  calendarType: "Business hours",
  businessHours: "08:30–17:30 (Asia/Ho_Chi_Minh)",
  workingDays: "Monday–Friday",
  holidayCalendar: "Jan 1, Apr 30, May 1, Sep 2 (2026)",
  criticalOverride: "CRITICAL tickets use 24/7 calendar deadlines.",
} as const;

export const SLA_POLICY_FILTER_KEYS = [
  "search",
  "priority",
  "status",
] as const;

export type SlaPolicyStatus = "ACTIVE" | "INACTIVE";

export interface SlaPolicyFilters {
  search: string;
  priority: TicketPriority | "";
  status: SlaPolicyStatus | "";
}

export const DEFAULT_SLA_POLICY_FILTERS: SlaPolicyFilters = {
  search: "",
  priority: "",
  status: "",
};

export interface SlaPolicySummary {
  total: number;
  active: number;
  inactive: number;
  coveredPriorities: number;
}

const UNIT_MINUTES = {
  m: 1,
  h: 60,
  d: 24 * 60,
} as const;

const MAX_DURATION_MINUTES = 5 * 365 * 24 * 60;
const DURATION_EXAMPLE = "Use a duration such as 4h, 90m or 1d 4h.";

export interface DurationParseResult {
  minutes: number | null;
  error: string | null;
}

/**
 * Parse durations like `4h`, `90m`, `1d`, `1d 4h` or `2h30m`.
 * A day is 24 hours, matching the backend's minute-based storage.
 */
export function parseDuration(input: string): DurationParseResult {
  const compact = input.trim().toLowerCase().replace(/\s+/g, "");
  if (!compact) {
    return { minutes: null, error: "Duration is required." };
  }
  if (!/^(?:\d+[mhd])+$/.test(compact)) {
    return { minutes: null, error: DURATION_EXAMPLE };
  }

  let minutes = 0;
  for (const match of compact.matchAll(/(\d+)([mhd])/g)) {
    minutes += Number(match[1]) * UNIT_MINUTES[match[2] as keyof typeof UNIT_MINUTES];
  }

  if (!Number.isFinite(minutes) || minutes <= 0) {
    return { minutes: null, error: "Duration must be greater than 0." };
  }
  if (minutes > MAX_DURATION_MINUTES) {
    return { minutes: null, error: "Duration is too long." };
  }
  return { minutes, error: null };
}

/** Compact editable form, e.g. `90` -> `1h 30m`, `1440` -> `1d`. */
export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const days = Math.floor(safe / UNIT_MINUTES.d);
  const hours = Math.floor((safe % UNIT_MINUTES.d) / UNIT_MINUTES.h);
  const mins = safe % UNIT_MINUTES.h;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  return parts.length > 0 ? parts.join(" ") : "0m";
}

function pluralize(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** Human-readable duration such as `1 day 4 hours`. */
export function formatDurationHumanized(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const days = Math.floor(safe / UNIT_MINUTES.d);
  const hours = Math.floor((safe % UNIT_MINUTES.d) / UNIT_MINUTES.h);
  const mins = safe % UNIT_MINUTES.h;
  const parts: string[] = [];
  if (days > 0) parts.push(pluralize(days, "day"));
  if (hours > 0) parts.push(pluralize(hours, "hour"));
  if (mins > 0) parts.push(pluralize(mins, "minute"));
  return parts.length > 0 ? parts.join(" ") : "0 minutes";
}

/** Preview combining the humanized duration with exact minutes. */
export function formatDurationPreview(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  return `${formatDurationHumanized(safe)} (${pluralize(safe, "minute")})`;
}

export interface SlaPolicyFormValues {
  name: string;
  priority: TicketPriority;
  firstResponse: string;
  resolution: string;
  active: SlaPolicyStatus;
}

export type SlaPolicyFormField = keyof SlaPolicyFormValues;

export const DEFAULT_SLA_POLICY_FORM_VALUES: SlaPolicyFormValues = {
  name: "",
  priority: "MEDIUM",
  firstResponse: "",
  resolution: "",
  active: "ACTIVE",
};

export interface SlaPolicyValidationContext {
  existing: readonly Pick<SlaPolicyResponse, "id" | "priority">[];
  editingId?: number;
}

export function validateSlaPolicyForm(
  values: SlaPolicyFormValues,
  { existing, editingId }: SlaPolicyValidationContext,
): Partial<Record<SlaPolicyFormField, string>> {
  const errors: Partial<Record<SlaPolicyFormField, string>> = {};
  const name = values.name.trim();

  if (!name) {
    errors.name = "Policy name is required.";
  } else if (name.length > 100) {
    errors.name = "Policy name must be 100 characters or fewer.";
  }

  const duplicatePriority = existing.find(
    (policy) =>
      policy.priority === values.priority && policy.id !== editingId,
  );
  if (duplicatePriority) {
    errors.priority = `An SLA policy for ${
      TICKET_PRIORITY_META[values.priority].label
    } already exists. Edit the existing policy instead.`;
  }

  let firstResponseMinutes: number | null = null;
  if (!values.firstResponse.trim()) {
    errors.firstResponse = "First response time is required.";
  } else {
    const parsed = parseDuration(values.firstResponse);
    if (parsed.minutes === null) {
      errors.firstResponse = parsed.error ?? DURATION_EXAMPLE;
    } else {
      firstResponseMinutes = parsed.minutes;
    }
  }

  let resolutionMinutes: number | null = null;
  if (!values.resolution.trim()) {
    errors.resolution = "Resolution time is required.";
  } else {
    const parsed = parseDuration(values.resolution);
    if (parsed.minutes === null) {
      errors.resolution = parsed.error ?? DURATION_EXAMPLE;
    } else {
      resolutionMinutes = parsed.minutes;
    }
  }

  if (
    !errors.resolution &&
    firstResponseMinutes !== null &&
    resolutionMinutes !== null &&
    resolutionMinutes < firstResponseMinutes
  ) {
    errors.resolution =
      "Resolution time must be greater than or equal to first response time.";
  }

  return errors;
}

export function toSlaPolicyPayload(
  values: SlaPolicyFormValues,
): SlaPolicyRequest {
  const firstResponse = parseDuration(values.firstResponse).minutes;
  const resolution = parseDuration(values.resolution).minutes;
  if (firstResponse === null || resolution === null) {
    throw new Error("Invalid SLA policy durations");
  }
  return {
    name: values.name.trim(),
    priority: values.priority,
    firstResponseMinutes: firstResponse,
    resolutionMinutes: resolution,
    active: values.active === "ACTIVE",
  };
}

export function toSlaPolicyFormValues(
  policy: SlaPolicyResponse,
): SlaPolicyFormValues {
  return {
    name: policy.name,
    priority: policy.priority,
    firstResponse: formatDuration(policy.firstResponseMinutes),
    resolution: formatDuration(policy.resolutionMinutes),
    active: policy.active ? "ACTIVE" : "INACTIVE",
  };
}

/** `PUT /sla/policies/{id}` requires the full request, not only `active`. */
export function toSlaPolicyStatusPayload(
  policy: SlaPolicyResponse,
  active: boolean,
): SlaPolicyRequest {
  return {
    name: policy.name,
    priority: policy.priority,
    firstResponseMinutes: policy.firstResponseMinutes,
    resolutionMinutes: policy.resolutionMinutes,
    active,
  };
}

export interface SlaPolicyServerErrors {
  fieldErrors: Partial<Record<SlaPolicyFormField, string>>;
  message: string;
}

const SERVER_FIELD_MAP: Record<string, SlaPolicyFormField> = {
  name: "name",
  priority: "priority",
  firstResponseMinutes: "firstResponse",
  resolutionMinutes: "resolution",
  active: "active",
};

export function mapSlaPolicyServerError(
  error: unknown,
): SlaPolicyServerErrors {
  const normalized = toApiError(error);
  const message = normalized.message.trim();
  const fieldErrors: Partial<Record<SlaPolicyFormField, string>> = {};

  for (const [field, value] of Object.entries(normalized.fieldErrors)) {
    const mapped = SERVER_FIELD_MAP[field];
    if (mapped && value.trim()) fieldErrors[mapped] = value;
  }

  if (/another sla policy already exists for priority/i.test(message)) {
    fieldErrors.priority = message;
  } else if (
    /resolution minutes must be greater than or equal to first response/i.test(
      message,
    )
  ) {
    fieldErrors.resolution = message;
  }

  return { fieldErrors, message };
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

function dateValue(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

const PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export function filterSlaPolicies(
  policies: readonly SlaPolicyResponse[],
  filters: SlaPolicyFilters,
): SlaPolicyResponse[] {
  const search = filters.search.trim().toLowerCase();
  return policies.filter((policy) => {
    if (search) {
      const haystack = [policy.name, policy.priority].join(" ").toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (filters.priority && policy.priority !== filters.priority) {
      return false;
    }
    if (filters.status === "ACTIVE" && !policy.active) return false;
    if (filters.status === "INACTIVE" && policy.active) return false;
    return true;
  });
}

export function hasActiveSlaPolicyFilters(filters: SlaPolicyFilters): boolean {
  return (
    filters.search.trim() !== "" ||
    filters.priority !== "" ||
    filters.status !== ""
  );
}

export function sortSlaPolicies(
  policies: readonly SlaPolicyResponse[],
  sortBy: string | null,
  direction: SortDirection,
): SlaPolicyResponse[] {
  const sign = direction === "ASC" ? 1 : -1;
  return [...policies].sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "priority":
        delta = PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
        break;
      case "firstResponseMinutes":
        delta = left.firstResponseMinutes - right.firstResponseMinutes;
        break;
      case "resolutionMinutes":
        delta = left.resolutionMinutes - right.resolutionMinutes;
        break;
      case "status":
        delta = Number(left.active) - Number(right.active);
        break;
      case "createdAt":
        delta = dateValue(left.createdAt) - dateValue(right.createdAt);
        break;
      case "name":
      default:
        delta = compareText(left.name, right.name);
        break;
    }
    if (delta !== 0) return delta * sign;
    return left.id - right.id;
  });
}

export function summarizeSlaPolicies(
  policies: readonly SlaPolicyResponse[],
): SlaPolicySummary {
  const active = policies.filter((policy) => policy.active).length;
  return {
    total: policies.length,
    active,
    inactive: policies.length - active,
    coveredPriorities: new Set(policies.map((policy) => policy.priority)).size,
  };
}

/* ------------------------------------------------------------------ */
/* SLA performance                                                    */
/* ------------------------------------------------------------------ */

export interface SlaPerformanceFilters {
  search: string;
  priority: TicketPriority | "";
  departmentId: string;
  slaStatus: SlaStatusValue | "";
}

export const EMPTY_SLA_PERFORMANCE_FILTERS: SlaPerformanceFilters = {
  search: "",
  priority: "",
  departmentId: "",
  slaStatus: "",
};

export interface SlaComplianceRow {
  met: number;
  breached: number;
  evaluated: number;
  complianceRate: number | null;
}

export interface SlaPriorityComplianceRow extends SlaComplianceRow {
  priority: TicketPriority;
  label: string;
}

export interface SlaDepartmentComplianceRow extends SlaComplianceRow {
  key: string;
  name: string;
}

export interface SlaBreachTrendPoint {
  key: string;
  label: string;
  breaches: number;
}

const SLA_STATUS_SORT_RANK: Record<string, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  ON_TRACK: 2,
  MET: 3,
  "N/A": 4,
};

const SLA_PRIORITY_RANK: Record<TicketPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function hasTrackedSlaStatus(ticket: TicketResponse): boolean {
  return ticket.slaStatus !== null && ticket.slaStatus !== "N/A";
}

/** Ticket IDs with a real SLA state (`MET` / `BREACHED` / active states). */
export function filterSlaPerformanceTickets(
  tickets: readonly TicketResponse[],
  filters: SlaPerformanceFilters,
): TicketResponse[] {
  const search = filters.search.trim().toLowerCase();

  return tickets.filter((ticket) => {
    if (!hasTrackedSlaStatus(ticket)) return false;

    if (search) {
      const haystack = [
        ticket.ticketNumber,
        ticket.title,
        ticket.assignedToName ?? "",
        ticket.departmentName ?? "",
        ticket.createdByName ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    if (filters.priority && ticket.priority !== filters.priority) {
      return false;
    }

    if (filters.departmentId === "none") {
      if (ticket.departmentId !== null) return false;
    } else if (filters.departmentId) {
      const departmentId = Number(filters.departmentId);
      if (
        !Number.isFinite(departmentId) ||
        ticket.departmentId !== departmentId
      ) {
        return false;
      }
    }

    if (filters.slaStatus && ticket.slaStatus !== filters.slaStatus) {
      return false;
    }

    return true;
  });
}

function summarizeCompliance(tickets: readonly TicketResponse[]): SlaComplianceRow {
  let met = 0;
  let breached = 0;
  for (const ticket of tickets) {
    if (ticket.slaStatus === "MET") met += 1;
    else if (ticket.slaStatus === "BREACHED") breached += 1;
  }
  const evaluated = met + breached;
  return {
    met,
    breached,
    evaluated,
    complianceRate:
      evaluated === 0 ? null : Math.round((met / evaluated) * 1000) / 10,
  };
}

/**
 * Compliance is evaluated against terminal SLA outcomes (`MET` vs `BREACHED`);
 * active tickets (`ON_TRACK` / `AT_RISK`) are shown in the table but not yet
 * counted in the rate, matching the backend report semantics.
 */
export function buildSlaPriorityCompliance(
  tickets: readonly TicketResponse[],
): SlaPriorityComplianceRow[] {
  return [...TICKET_PRIORITIES].map((priority) => ({
    priority,
    label: TICKET_PRIORITY_META[priority].label,
    ...summarizeCompliance(
      tickets.filter((ticket) => ticket.priority === priority),
    ),
  }));
}

export function buildSlaDepartmentCompliance(
  tickets: readonly TicketResponse[],
): SlaDepartmentComplianceRow[] {
  const groups = new Map<
    string,
    { key: string; name: string; tickets: TicketResponse[] }
  >();

  for (const ticket of tickets) {
    if (!hasTrackedSlaStatus(ticket)) continue;
    const key = ticket.departmentId === null ? "none" : String(ticket.departmentId);
    const existing = groups.get(key);
    if (existing) {
      existing.tickets.push(ticket);
    } else {
      groups.set(key, {
        key,
        name:
          ticket.departmentId === null
            ? "Unassigned Department"
            : ticket.departmentName ?? `Department #${ticket.departmentId}`,
        tickets: [ticket],
      });
    }
  }

  return [...groups.values()]
    .sort((left, right) => {
      if (left.key === "none") return 1;
      if (right.key === "none") return -1;
      return compareText(left.name, right.name);
    })
    .map((group) => ({
      key: group.key,
      name: group.name,
      ...summarizeCompliance(group.tickets),
    }));
}

// Align trend buckets with the local-time timestamps shown in the table.
const TREND_MONTH_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
});

function trendBucket(value: string | null): { key: string; label: string } | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  return {
    key: `${year}-${month}`,
    label: TREND_MONTH_FORMAT.format(parsed),
  };
}

/** Counts breached tickets per month using the SLA deadline (fallback created). */
export function buildSlaBreachTrend(
  tickets: readonly TicketResponse[],
): SlaBreachTrendPoint[] {
  const buckets = new Map<string, SlaBreachTrendPoint>();

  for (const ticket of tickets) {
    if (ticket.slaStatus !== "BREACHED") continue;
    const bucket = trendBucket(ticket.slaDueAt ?? ticket.createdAt);
    if (!bucket) continue;
    const existing = buckets.get(bucket.key);
    if (existing) {
      existing.breaches += 1;
    } else {
      buckets.set(bucket.key, {
        key: bucket.key,
        label: bucket.label,
        breaches: 1,
      });
    }
  }

  return [...buckets.values()].sort((left, right) =>
    left.key.localeCompare(right.key),
  );
}

export type SlaPerformanceSortColumn =
  | "ticketNumber"
  | "priority"
  | "departmentName"
  | "assignedToName"
  | "slaDueAt"
  | "slaStatus";

export function sortSlaPerformanceTickets(
  tickets: readonly TicketResponse[],
  sortBy: string | null,
  direction: SortDirection,
): TicketResponse[] {
  const sign = direction === "ASC" ? 1 : -1;
  return [...tickets].sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "priority":
        delta = SLA_PRIORITY_RANK[left.priority] - SLA_PRIORITY_RANK[right.priority];
        break;
      case "departmentName":
        delta = compareText(
          left.departmentName ?? "",
          right.departmentName ?? "",
        );
        break;
      case "assignedToName":
        delta = compareText(left.assignedToName ?? "", right.assignedToName ?? "");
        break;
      case "slaDueAt":
        if (left.slaDueAt === null && right.slaDueAt === null) delta = 0;
        else if (left.slaDueAt === null) delta = 1;
        else if (right.slaDueAt === null) delta = -1;
        else delta = dateValue(left.slaDueAt) - dateValue(right.slaDueAt);
        break;
      case "slaStatus":
        delta =
          (SLA_STATUS_SORT_RANK[left.slaStatus ?? "N/A"] ?? 9) -
          (SLA_STATUS_SORT_RANK[right.slaStatus ?? "N/A"] ?? 9);
        break;
      case "ticketNumber":
      default:
        delta = compareText(left.ticketNumber, right.ticketNumber);
        break;
    }
    if (delta !== 0) return delta * sign;
    return left.id - right.id;
  });
}

export function slaComplianceTone(rate: number | null): BadgeTone {
  if (rate === null) return "gray";
  if (rate >= 90) return "green";
  if (rate >= 75) return "yellow";
  return "red";
}

export function slaStatusTone(status: SlaStatusValue): BadgeTone {
  switch (status) {
    case "MET":
    case "ON_TRACK":
      return "green";
    case "AT_RISK":
      return "yellow";
    case "BREACHED":
      return "red";
    default:
      return "gray";
  }
}
