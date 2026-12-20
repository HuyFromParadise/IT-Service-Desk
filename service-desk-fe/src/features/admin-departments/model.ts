import type {
  DepartmentRequest,
  DepartmentResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { toApiError } from "@/lib/api-error";
import type { SortDirection } from "@/types/api";

export type DepartmentStatus = "ACTIVE" | "INACTIVE";

export const DEPARTMENT_STATUS_LABELS: Record<DepartmentStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export interface DepartmentPreferences {
  /** Department id -> browser-local code override. */
  codes: Record<string, string>;
  /** Department id -> browser-local activation state. */
  statuses: Record<string, DepartmentStatus>;
}

export const EMPTY_DEPARTMENT_PREFERENCES: DepartmentPreferences = {
  codes: {},
  statuses: {},
};

const ACTIVE_TICKET_STATUSES = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "REOPENED",
]);

const RESOLVED_TICKET_STATUSES = new Set(["RESOLVED", "CLOSED"]);

const DEPARTMENT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{0,19}$/;

export function deriveDepartmentCode(name: string): string {
  const derived = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 20)
    .replace(/-+$/g, "");
  return derived || "DEPT";
}

export function normalizeDepartmentCode(value: string): string {
  return value.trim().toUpperCase();
}

export function validateDepartmentCode(value: string): string | null {
  const code = normalizeDepartmentCode(value);
  if (!code) return "Department code is required.";
  if (!DEPARTMENT_CODE_PATTERN.test(code)) {
    return "Use 1-20 uppercase letters, numbers or hyphens, starting with a letter or number.";
  }
  return null;
}

export interface DepartmentRow extends DepartmentResponse {
  code: string;
  status: DepartmentStatus;
  managers: UserDetailResponse[];
  managerNames: string[];
  memberCount: number;
  agentCount: number;
  activeTicketCount: number;
  resolvedTicketCount: number;
}

export function buildDepartmentRows(
  departments: readonly DepartmentResponse[],
  users: readonly UserDetailResponse[],
  tickets: readonly TicketResponse[],
  preferences: DepartmentPreferences = EMPTY_DEPARTMENT_PREFERENCES,
): DepartmentRow[] {
  return departments.map((department) => {
    const members = users.filter(
      (user) => user.departmentId === department.id,
    );
    const managers = members
      .filter((user) => user.roles.includes("ROLE_MANAGER"))
      .sort(
        (left, right) =>
          Number(right.status === "ACTIVE") -
            Number(left.status === "ACTIVE") ||
          left.fullName.localeCompare(right.fullName, undefined, {
            sensitivity: "base",
          }) ||
          left.id - right.id,
      );
    const departmentTickets = tickets.filter(
      (ticket) => ticket.departmentId === department.id,
    );
    const codeOverride = preferences.codes[String(department.id)];
    const statusOverride = preferences.statuses[String(department.id)];

    return {
      ...department,
      code:
        codeOverride && normalizeDepartmentCode(codeOverride)
          ? normalizeDepartmentCode(codeOverride)
          : deriveDepartmentCode(department.name),
      status: statusOverride ?? "ACTIVE",
      managers,
      managerNames: managers.map((manager) => manager.fullName),
      // The backend userCount is authoritative when the user snapshot is
      // partial; the member list itself comes from the same users array.
      memberCount: Math.max(department.userCount, members.length),
      agentCount: members.filter((user) =>
        user.roles.includes("ROLE_AGENT"),
      ).length,
      activeTicketCount: departmentTickets.filter((ticket) =>
        ACTIVE_TICKET_STATUSES.has(ticket.status),
      ).length,
      resolvedTicketCount: departmentTickets.filter((ticket) =>
        RESOLVED_TICKET_STATUSES.has(ticket.status),
      ).length,
    };
  });
}

export interface DepartmentFilters {
  search: string;
  status: DepartmentStatus | "";
  /** "all", "none", or a numeric manager user id as a string. */
  managerId: string;
}

export const DEFAULT_DEPARTMENT_FILTERS: DepartmentFilters = {
  search: "",
  status: "",
  managerId: "all",
};

export function filterDepartmentRows(
  rows: readonly DepartmentRow[],
  filters: DepartmentFilters,
): DepartmentRow[] {
  const search = filters.search.trim().toLowerCase();

  return rows.filter((row) => {
    if (search) {
      const haystack = [
        row.name,
        row.code,
        row.description ?? "",
        ...row.managerNames,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (filters.status && row.status !== filters.status) return false;
    if (filters.managerId === "none") {
      if (row.managers.length > 0) return false;
    } else if (
      filters.managerId !== "all" &&
      filters.managerId !== "" &&
      !row.managers.some(
        (manager) => String(manager.id) === filters.managerId,
      )
    ) {
      return false;
    }
    return true;
  });
}

export function hasActiveDepartmentFilters(
  filters: DepartmentFilters,
): boolean {
  return (
    filters.search.trim() !== "" ||
    filters.status !== "" ||
    (filters.managerId !== "all" && filters.managerId !== "")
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

export const DEPARTMENT_SORTABLE_COLUMNS = [
  "name",
  "code",
  "managerNames",
  "memberCount",
  "agentCount",
  "activeTicketCount",
  "status",
  "createdAt",
] as const;

export function sortDepartmentRows(
  rows: readonly DepartmentRow[],
  sortBy: string | null,
  direction: SortDirection,
): DepartmentRow[] {
  const sign = direction === "ASC" ? 1 : -1;

  return [...rows].sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "code":
        delta = compareText(left.code, right.code);
        break;
      case "managerNames":
        delta = compareText(
          left.managerNames.join(", "),
          right.managerNames.join(", "),
        );
        break;
      case "memberCount":
        delta = left.memberCount - right.memberCount;
        break;
      case "agentCount":
        delta = left.agentCount - right.agentCount;
        break;
      case "activeTicketCount":
        delta = left.activeTicketCount - right.activeTicketCount;
        break;
      case "status":
        delta = compareText(left.status, right.status);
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

export interface DepartmentSummary {
  totalDepartments: number;
  activeDepartments: number;
  inactiveDepartments: number;
  totalMembers: number;
  activeTickets: number;
}

export function summarizeDepartments(
  rows: readonly DepartmentRow[],
): DepartmentSummary {
  return {
    totalDepartments: rows.length,
    activeDepartments: rows.filter((row) => row.status === "ACTIVE").length,
    inactiveDepartments: rows.filter((row) => row.status === "INACTIVE").length,
    totalMembers: rows.reduce((total, row) => total + row.memberCount, 0),
    activeTickets: rows.reduce(
      (total, row) => total + row.activeTicketCount,
      0,
    ),
  };
}

export interface DepartmentFormValues {
  name: string;
  code: string;
  description: string;
  managerId: string;
  status: DepartmentStatus;
}

export const DEFAULT_DEPARTMENT_FORM_VALUES: DepartmentFormValues = {
  name: "",
  code: "",
  description: "",
  managerId: "",
  status: "ACTIVE",
};

export type DepartmentFormField = keyof DepartmentFormValues;

export interface DepartmentValidationContext {
  existing: readonly Pick<DepartmentRow, "id" | "name" | "code">[];
  editingId?: number;
}

export function validateDepartmentForm(
  values: DepartmentFormValues,
  { existing, editingId }: DepartmentValidationContext,
): Partial<Record<DepartmentFormField, string>> {
  const errors: Partial<Record<DepartmentFormField, string>> = {};
  const others = existing.filter((row) => row.id !== editingId);

  const name = values.name.trim();
  if (!name) {
    errors.name = "Department name is required.";
  } else if (name.length > 100) {
    errors.name = "Department name must be 100 characters or fewer.";
  } else if (
    others.some(
      (row) =>
        row.name.localeCompare(name, undefined, { sensitivity: "base" }) === 0,
    )
  ) {
    errors.name = "A department with this name already exists.";
  }

  const code = normalizeDepartmentCode(values.code);
  const codeError = validateDepartmentCode(code);
  if (codeError) {
    errors.code = codeError;
  } else if (others.some((row) => row.code === code)) {
    errors.code = "Department code is already in use.";
  }

  if (values.description.trim().length > 500) {
    errors.description = "Description must be 500 characters or fewer.";
  }

  if (values.managerId !== "" && !/^[1-9]\d*$/.test(values.managerId)) {
    errors.managerId = "Select a valid manager.";
  }

  return errors;
}

export function toDepartmentPayload(
  values: DepartmentFormValues,
): DepartmentRequest {
  const payload: DepartmentRequest = { name: values.name.trim() };
  const description = values.description.trim();
  if (description) payload.description = description;
  return payload;
}

const FORM_FIELDS: ReadonlySet<string> = new Set([
  "name",
  "code",
  "description",
  "managerId",
  "status",
]);

export interface DepartmentServerErrors {
  fieldErrors: Partial<Record<DepartmentFormField, string>>;
  message: string;
}

export function mapDepartmentServerError(
  error: unknown,
): DepartmentServerErrors {
  const rawMessage =
    error instanceof Error && error.message.trim()
      ? error.message.trim()
      : null;
  if (rawMessage && /already exists/i.test(rawMessage)) {
    return { fieldErrors: { name: rawMessage }, message: rawMessage };
  }

  const normalized = toApiError(error);
  const fieldErrors: Partial<Record<DepartmentFormField, string>> = {};
  for (const [field, message] of Object.entries(normalized.fieldErrors)) {
    if (FORM_FIELDS.has(field) && message.trim()) {
      fieldErrors[field as DepartmentFormField] = message;
    }
  }

  return { fieldErrors, message: normalized.message };
}

export function filterDepartmentMembers(
  users: readonly UserDetailResponse[],
  departmentId: number,
): UserDetailResponse[] {
  return users
    .filter((user) => user.departmentId === departmentId)
    .sort(
      (left, right) =>
        left.fullName.localeCompare(right.fullName, undefined, {
          sensitivity: "base",
        }) || left.id - right.id,
    );
}

export function filterDepartmentTickets(
  tickets: readonly TicketResponse[],
  departmentId: number,
): TicketResponse[] {
  return tickets
    .filter((ticket) => ticket.departmentId === departmentId)
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
        right.id - left.id,
    );
}
