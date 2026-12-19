import {
  API_ROLES,
  type ApiRole,
  type AuditLogResponse,
  type CreateUserRequest,
  type SortDirection,
  type UserDetailResponse,
  type UserStatus,
} from "@/types/api";

export const USER_ROLE_LABELS: Record<ApiRole, string> = {
  ROLE_USER: "User",
  ROLE_EMPLOYEE: "Employee",
  ROLE_AGENT: "Agent",
  ROLE_MANAGER: "Manager",
  ROLE_ADMIN: "Administrator",
};

export const USER_ROLE_OPTIONS: ReadonlyArray<{
  value: ApiRole;
  label: string;
}> = API_ROLES.map((value) => ({
  value,
  label: USER_ROLE_LABELS[value],
}));

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  LOCKED: "Locked",
};

export const LAST_ADMIN_MESSAGE =
  "You cannot remove the last active administrator. Assign another active administrator first.";

export const LAST_ADMIN_UNVERIFIED_MESSAGE =
  "Could not verify administrator coverage. Refresh the page and try again.";

/** Canonical ordering so role badges, selects and sorting stay deterministic. */
export function sortUserRoles(roles: readonly ApiRole[]): ApiRole[] {
  const positions = new Map<ApiRole, number>(
    API_ROLES.map((role, index) => [role, index]),
  );
  return [...new Set(roles)].sort(
    (left, right) =>
      (positions.get(left) ?? Number.MAX_SAFE_INTEGER) -
      (positions.get(right) ?? Number.MAX_SAFE_INTEGER),
  );
}

export interface UserDirectoryRow extends UserDetailResponse {
  createdAt: string | null;
  lastLoginAt: string | null;
}

export interface UserSummary {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
}

export interface UserFilters {
  search: string;
  role: ApiRole | "";
  /** "all", "none" (no department), or a numeric department id as a string. */
  departmentId: string;
  status: UserStatus | "";
  createdFrom: string;
  createdTo: string;
}

export const DEFAULT_USER_FILTERS: UserFilters = {
  search: "",
  role: "",
  departmentId: "all",
  status: "",
  createdFrom: "",
  createdTo: "",
};

function latestTimestamp(
  current: string | null,
  candidate: string,
): string | null {
  const candidateTime = Date.parse(candidate);
  if (Number.isNaN(candidateTime)) return current;
  if (current === null) return candidate;
  const currentTime = Date.parse(current);
  return Number.isNaN(currentTime) || candidateTime > currentTime
    ? candidate
    : current;
}

function earliestTimestamp(
  current: string | null,
  candidate: string,
): string | null {
  const candidateTime = Date.parse(candidate);
  if (Number.isNaN(candidateTime)) return current;
  if (current === null) return candidate;
  const currentTime = Date.parse(current);
  return Number.isNaN(currentTime) || candidateTime < currentTime
    ? candidate
    : current;
}

function isCreationLogFor(log: AuditLogResponse, user: UserDetailResponse) {
  if (log.action !== "USER_CREATED" && log.action !== "USER_REGISTERED") {
    return false;
  }
  if (log.entityType !== "User") return false;
  if (log.entityId !== null && log.entityId !== undefined) {
    return log.entityId === user.id;
  }
  // Only fall back to email when the audit entry has no entity id; otherwise a
  // reused email would attribute the earlier user's creation date to this one.
  return log.newValue?.toLowerCase() === user.email.toLowerCase();
}

/**
 * Enrich users with account creation and last-login timestamps derived from
 * audit logs (the backend user DTO does not expose either field).
 */
export function deriveUserRows(
  users: readonly UserDetailResponse[],
  logs: readonly AuditLogResponse[],
): UserDirectoryRow[] {
  return users.map((user) => {
    let createdAt: string | null = null;
    let lastLoginAt: string | null = null;

    for (const log of logs) {
      if (isCreationLogFor(log, user)) {
        createdAt = earliestTimestamp(createdAt, log.createdAt);
      }
      if (log.action === "USER_LOGIN" && log.userId === user.id) {
        lastLoginAt = latestTimestamp(lastLoginAt, log.createdAt);
      }
    }

    return { ...user, roles: sortUserRoles(user.roles), createdAt, lastLoginAt };
  });
}

export function summarizeUsers(
  users: readonly Pick<UserDetailResponse, "status">[],
): UserSummary {
  return {
    totalUsers: users.length,
    activeUsers: users.filter((user) => user.status === "ACTIVE").length,
    inactiveUsers: users.filter((user) => user.status === "INACTIVE").length,
    lockedUsers: users.filter((user) => user.status === "LOCKED").length,
  };
}

function parseLocalDay(
  value: string,
  endOfDay: boolean,
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) date.setHours(23, 59, 59, 999);
  return date.getTime();
}

export function filterUserRows(
  rows: readonly UserDirectoryRow[],
  filters: UserFilters,
): UserDirectoryRow[] {
  const search = filters.search.trim().toLowerCase();
  const from = filters.createdFrom
    ? parseLocalDay(filters.createdFrom, false)
    : null;
  const to = filters.createdTo
    ? parseLocalDay(filters.createdTo, true)
    : null;
  const createdActive = filters.createdFrom !== "" || filters.createdTo !== "";

  return rows.filter((row) => {
    if (
      search &&
      !row.fullName.toLowerCase().includes(search) &&
      !row.email.toLowerCase().includes(search)
    ) {
      return false;
    }
    if (filters.role && !row.roles.includes(filters.role)) return false;
    if (filters.departmentId === "none") {
      if (row.departmentId !== null) return false;
    } else if (filters.departmentId !== "all" && filters.departmentId !== "") {
      if (row.departmentId !== Number(filters.departmentId)) return false;
    }
    if (filters.status && row.status !== filters.status) return false;

    if (createdActive) {
      if (!row.createdAt) return false;
      const created = Date.parse(row.createdAt);
      if (Number.isNaN(created)) return false;
      if (from !== null && created < from) return false;
      if (to !== null && created > to) return false;
    }

    return true;
  });
}

export function hasActiveUserFilters(filters: UserFilters): boolean {
  return (
    filters.search.trim() !== "" ||
    filters.role !== "" ||
    (filters.departmentId !== "all" && filters.departmentId !== "") ||
    filters.status !== "" ||
    filters.createdFrom !== "" ||
    filters.createdTo !== ""
  );
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

function dateValue(value: string | null): number {
  if (!value) return Number.NEGATIVE_INFINITY;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

export const USER_SORTABLE_COLUMNS = [
  "fullName",
  "email",
  "roles",
  "departmentName",
  "status",
  "createdAt",
  "lastLoginAt",
] as const;

export function sortUserRows(
  rows: readonly UserDirectoryRow[],
  sortBy: string | null,
  direction: SortDirection,
): UserDirectoryRow[] {
  const sign = direction === "ASC" ? 1 : -1;
  return [...rows].sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "email":
        delta = compareText(left.email, right.email);
        break;
      case "roles":
        delta = compareText(
          left.roles.map((role) => USER_ROLE_LABELS[role] ?? role).join(","),
          right.roles.map((role) => USER_ROLE_LABELS[role] ?? role).join(","),
        );
        break;
      case "departmentName":
        delta = compareText(
          left.departmentName ?? "",
          right.departmentName ?? "",
        );
        break;
      case "status":
        delta = compareText(left.status, right.status);
        break;
      case "createdAt":
        delta = dateValue(left.createdAt) - dateValue(right.createdAt);
        break;
      case "lastLoginAt":
        delta = dateValue(left.lastLoginAt) - dateValue(right.lastLoginAt);
        break;
      case "fullName":
      default:
        delta = compareText(left.fullName, right.fullName);
        break;
    }
    if (delta !== 0) return delta * sign;
    return left.id - right.id;
  });
}

export interface AdminRemovalChanges {
  status?: UserStatus;
  roles?: readonly ApiRole[];
}

/**
 * Frontend guard mirroring the missing backend last-admin rule: at least one
 * active administrator must remain after a status or role change.
 */
export function validateAdminRemoval(
  users: readonly Pick<
    UserDetailResponse,
    "id" | "status" | "roles"
  >[],
  targetId: number,
  changes: AdminRemovalChanges,
): string | null {
  const target = users.find((user) => user.id === targetId);
  if (!target) return LAST_ADMIN_UNVERIFIED_MESSAGE;

  const targetIsActiveAdmin =
    target.status === "ACTIVE" && target.roles.includes("ROLE_ADMIN");
  if (!targetIsActiveAdmin) return null;

  const activeAdminCount = users.filter(
    (user) =>
      user.status === "ACTIVE" && user.roles.includes("ROLE_ADMIN"),
  ).length;
  if (activeAdminCount > 1) return null;

  const losesStatus =
    changes.status !== undefined && changes.status !== "ACTIVE";
  const losesAdminRole =
    changes.roles !== undefined && !changes.roles.includes("ROLE_ADMIN");

  return losesStatus || losesAdminRole ? LAST_ADMIN_MESSAGE : null;
}

export type InvitationMethod = "temporary-password" | "email-invite";

export interface CreateUserFormValues {
  fullName: string;
  email: string;
  invitationMethod: InvitationMethod;
  password: string;
  confirmPassword: string;
  departmentId: string;
  roles: ApiRole[];
}

export type CreateUserField = keyof CreateUserFormValues;

export const DEFAULT_CREATE_USER_VALUES: CreateUserFormValues = {
  fullName: "",
  email: "",
  invitationMethod: "temporary-password",
  password: "",
  confirmPassword: "",
  departmentId: "",
  roles: ["ROLE_EMPLOYEE"],
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCreateUserForm(
  values: CreateUserFormValues,
): Partial<Record<CreateUserField, string>> {
  const errors: Partial<Record<CreateUserField, string>> = {};

  const fullName = values.fullName.trim();
  if (!fullName) errors.fullName = "Full name is required.";
  else if (fullName.length > 150) {
    errors.fullName = "Full name must be 150 characters or fewer.";
  }

  const email = values.email.trim();
  if (!email) errors.email = "Email is required.";
  else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (values.invitationMethod !== "temporary-password") {
    errors.invitationMethod =
      "Email invitations are not available yet. Use a temporary password.";
  }

  if (!values.password) {
    errors.password = "Password is required.";
  } else if (values.password.length < 8) {
    errors.password = "Password must be at least 8 characters.";
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Confirm the password.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (
    values.departmentId !== "" &&
    !/^[1-9]\d*$/.test(values.departmentId)
  ) {
    errors.departmentId = "Select a valid department.";
  }

  if (values.roles.length === 0) {
    errors.roles = "Select at least one role.";
  }

  return errors;
}

export function toCreateUserPayload(
  values: CreateUserFormValues,
): CreateUserRequest {
  return {
    fullName: values.fullName.trim(),
    email: values.email.trim().toLowerCase(),
    password: values.password,
    departmentId:
      values.departmentId === "" ? null : Number(values.departmentId),
    roles: [...new Set(values.roles)],
  };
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

function describeLog(log: AuditLogResponse): string {
  if (log.oldValue && log.newValue) {
    return `${log.oldValue} → ${log.newValue}`;
  }
  return log.newValue ?? log.oldValue ?? "—";
}

export interface UserActivityRow {
  id: number;
  actor: string;
  action: string;
  entity: string;
  description: string;
  createdAt: string;
}

export function buildUserActivityRows(
  logs: readonly AuditLogResponse[],
  users: readonly UserDetailResponse[],
): UserActivityRow[] {
  const names = new Map(users.map((user) => [user.id, user.fullName]));

  return [...logs]
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
        right.id - left.id,
    )
    .map((log) => ({
      id: log.id,
      actor:
        log.userId === null
          ? "System"
          : names.get(log.userId) ?? `User #${log.userId}`,
      action: humanizeAction(log.action),
      entity:
        log.entityId === null
          ? log.entityType
          : `${log.entityType} #${log.entityId}`,
      description: describeLog(log),
      createdAt: log.createdAt,
    }));
}
