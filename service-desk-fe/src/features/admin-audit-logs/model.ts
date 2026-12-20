import { toApiError } from "@/lib/api-error";
import type {
  AuditLogResponse,
  SortDirection,
  UserDetailResponse,
} from "@/types/api";

export const AUDIT_FILTER_KEYS = [
  "userId",
  "action",
  "entityType",
  "entityId",
  "from",
  "to",
] as const;

export type AuditFilterKey = (typeof AUDIT_FILTER_KEYS)[number];
export type AuditFilters = Partial<Record<AuditFilterKey, string>>;

export const EMPTY_AUDIT_FILTERS: AuditFilters = {};

export const AUDIT_SORTABLE_COLUMNS = [
  "createdAt",
  "userName",
  "actionLabel",
  "entityType",
  "entityId",
  "ipAddress",
] as const;

export interface AuditLogRow {
  id: number;
  userId: number | null;
  userName: string;
  userEmail: string | null;
  action: string;
  actionLabel: string;
  entityType: string;
  entityId: number | null;
  description: string;
  ipAddress: string | null;
  createdAt: string;
  oldValue: string | null;
  newValue: string | null;
  user: UserDetailResponse | null;
}

export function humanizeAuditAction(value: string): string {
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

export function describeAuditLog(log: Pick<AuditLogResponse, "oldValue" | "newValue">): string {
  if (log.oldValue && log.newValue) {
    return `${log.oldValue} -> ${log.newValue}`;
  }
  return log.newValue ?? log.oldValue ?? "—";
}

function timestampValue(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

/**
 * Admin audit logs only carry `userId`; names are resolved from the user
 * directory. Missing users fall back to `User #id` so entries remain readable
 * after an account is removed from the directory snapshot.
 */
export function buildAuditLogRows(
  logs: readonly AuditLogResponse[],
  users: readonly UserDetailResponse[],
): AuditLogRow[] {
  const usersById = new Map(users.map((user) => [user.id, user]));

  return [...logs]
    .sort(
      (left, right) =>
        timestampValue(right.createdAt) - timestampValue(left.createdAt) ||
        right.id - left.id,
    )
    .map((log) => {
      const user = log.userId === null ? null : usersById.get(log.userId) ?? null;
      return {
        id: log.id,
        userId: log.userId,
        userName:
          log.userId === null
            ? "System"
            : user?.fullName ?? `User #${log.userId}`,
        userEmail: user?.email ?? null,
        action: log.action,
        actionLabel: humanizeAuditAction(log.action),
        entityType: log.entityType,
        entityId: log.entityId,
        description: describeAuditLog(log),
        ipAddress: log.ipAddress,
        createdAt: log.createdAt,
        oldValue: log.oldValue,
        newValue: log.newValue,
        user,
      };
    });
}

function parseLocalDay(value: string, endOfDay = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export function filterAuditLogRows(
  rows: readonly AuditLogRow[],
  filters: AuditFilters,
): AuditLogRow[] {
  const userId = filters.userId?.trim() ?? "";
  const action = filters.action?.trim() ?? "";
  const entityType = (filters.entityType?.trim() ?? "").toLowerCase();
  const entityId = filters.entityId?.trim() ?? "";
  const from = filters.from ? parseLocalDay(filters.from) : null;
  const to = filters.to ? parseLocalDay(filters.to, true) : null;

  if (entityId && !/^\d+$/.test(entityId)) return [];

  return rows.filter((row) => {
    if (userId) {
      if (userId.toLowerCase() === "system") {
        if (row.userId !== null) return false;
      } else if (String(row.userId ?? "") !== userId) {
        return false;
      }
    }
    if (action && row.action !== action) return false;
    if (entityType && row.entityType.toLowerCase() !== entityType) {
      return false;
    }
    if (entityId && String(row.entityId ?? "") !== entityId) return false;

    const created = timestampValue(row.createdAt);
    if (from !== null && (Number.isNaN(created) || created < from)) {
      return false;
    }
    if (to !== null && (Number.isNaN(created) || created > to)) return false;

    return true;
  });
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

export function sortAuditLogRows(
  rows: readonly AuditLogRow[],
  sortBy: string | null,
  direction: SortDirection,
): AuditLogRow[] {
  const sign = direction === "ASC" ? 1 : -1;
  return [...rows].sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "userName":
        delta = compareText(left.userName, right.userName);
        break;
      case "actionLabel":
        delta = compareText(left.actionLabel, right.actionLabel);
        break;
      case "entityType":
        delta = compareText(left.entityType, right.entityType);
        break;
      case "entityId": {
        if (left.entityId === null && right.entityId === null) {
          delta = 0;
        } else if (left.entityId === null) {
          return 1;
        } else if (right.entityId === null) {
          return -1;
        } else {
          delta = left.entityId - right.entityId;
        }
        break;
      }
      case "ipAddress":
        delta = compareText(left.ipAddress ?? "", right.ipAddress ?? "");
        break;
      case "createdAt":
      default:
        delta =
          timestampValue(left.createdAt) - timestampValue(right.createdAt);
        break;
    }
    if (delta !== 0) return delta * sign;
    return left.id - right.id;
  });
}

export function buildAuditFilterOptions(rows: readonly AuditLogRow[]): {
  actions: string[];
  entityTypes: string[];
} {
  const actions = new Set<string>();
  const entityTypes = new Set<string>();
  for (const row of rows) {
    actions.add(row.action);
    entityTypes.add(row.entityType);
  }
  return {
    actions: [...actions].sort(compareText),
    entityTypes: [...entityTypes].sort(compareText),
  };
}

export function relatedEntityHref(row: AuditLogRow): string | null {
  if (row.entityId === null) return null;
  const type = row.entityType.toLowerCase();
  if (type === "ticket") return `/admin/tickets?ticket=${row.entityId}`;
  if (type === "user") return `/admin/users/${row.entityId}`;
  return null;
}

/* ------------------------------------------------------------------ */
/* Audit value diff                                                   */
/* ------------------------------------------------------------------ */

export type AuditDiffChange = "added" | "removed" | "changed" | "unchanged";

export interface AuditDiffEntry {
  key: string;
  field: string;
  before: string | null;
  after: string | null;
  change: AuditDiffChange;
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === "id") return "ID";
      if (lower === "sla") return "SLA";
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function parseJsonObject(value: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function stringifyValue(value: unknown): string | null {
  if (value === undefined) return null;
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return JSON.stringify(value);
}

function isEmptyValue(value: string | null): boolean {
  return value === null || value.trim() === "";
}

function plainDiff(before: string | null, after: string | null): AuditDiffEntry[] {
  if (isEmptyValue(before) && isEmptyValue(after)) return [];
  const normalizedBefore = isEmptyValue(before) ? null : before;
  const normalizedAfter = isEmptyValue(after) ? null : after;

  let change: AuditDiffChange;
  if (normalizedBefore === null) change = "added";
  else if (normalizedAfter === null) change = "removed";
  else if (normalizedBefore === normalizedAfter) change = "unchanged";
  else change = "changed";

  return [
    {
      key: "value",
      field: "Value",
      before: normalizedBefore,
      after: normalizedAfter,
      change,
    },
  ];
}

/**
 * Produce field-level diff entries. When both values are JSON objects the
 * union of keys is compared, marking added/removed/changed fields distinctly;
 * plain strings (the shape most backend audit entries use) compare as a single
 * value entry.
 */
export function buildAuditDiff(
  oldValue: string | null,
  newValue: string | null,
): AuditDiffEntry[] {
  if (isEmptyValue(oldValue) || isEmptyValue(newValue)) {
    return plainDiff(oldValue, newValue);
  }

  const beforeObject = parseJsonObject(oldValue as string);
  const afterObject = parseJsonObject(newValue as string);
  if (!beforeObject || !afterObject) {
    return plainDiff(oldValue, newValue);
  }

  const keys = new Set([...Object.keys(beforeObject), ...Object.keys(afterObject)]);
  return [...keys].map((key) => {
    const hasBefore = Object.prototype.hasOwnProperty.call(beforeObject, key);
    const hasAfter = Object.prototype.hasOwnProperty.call(afterObject, key);
    const before = hasBefore ? stringifyValue(beforeObject[key]) : null;
    const after = hasAfter ? stringifyValue(afterObject[key]) : null;

    let change: AuditDiffChange;
    if (!hasBefore) change = "added";
    else if (!hasAfter) change = "removed";
    else if (before === after) change = "unchanged";
    else change = "changed";

    return {
      key,
      field: formatFieldLabel(key),
      before,
      after,
      change,
    };
  });
}

export function hasActiveAuditFilters(filters: AuditFilters): boolean {
  return AUDIT_FILTER_KEYS.some(
    (key) => (filters[key] ?? "").trim() !== "",
  );
}

export function auditErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return toApiError(error).message || undefined;
}
