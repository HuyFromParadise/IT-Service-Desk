import type {
  CategoryRequest,
  CategoryResponse,
  SortDirection,
  TicketResponse,
} from "@/types/api";
import { toApiError } from "@/lib/api-error";

export type CategoryStatus = "ACTIVE" | "INACTIVE";

export const CATEGORY_STATUS_LABELS: Record<CategoryStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};

export interface CategoryRow extends CategoryResponse {
  ticketCount: number;
}

export function buildCategoryRows(
  categories: readonly CategoryResponse[],
  tickets: readonly TicketResponse[],
): CategoryRow[] {
  const counts = new Map<number, number>();
  for (const ticket of tickets) {
    if (ticket.categoryId === null) continue;
    counts.set(ticket.categoryId, (counts.get(ticket.categoryId) ?? 0) + 1);
  }
  return categories.map((category) => ({
    ...category,
    ticketCount: counts.get(category.id) ?? 0,
  }));
}

export interface CategorySummary {
  totalCategories: number;
  activeCategories: number;
  inactiveCategories: number;
  categorizedTickets: number;
}

export function summarizeCategories(
  rows: readonly CategoryRow[],
): CategorySummary {
  return {
    totalCategories: rows.length,
    activeCategories: rows.filter((row) => row.active).length,
    inactiveCategories: rows.filter((row) => !row.active).length,
    categorizedTickets: rows.reduce((total, row) => total + row.ticketCount, 0),
  };
}

export interface CategoryFilters {
  search: string;
  status: CategoryStatus | "";
}

export const DEFAULT_CATEGORY_FILTERS: CategoryFilters = {
  search: "",
  status: "",
};

export function filterCategoryRows(
  rows: readonly CategoryRow[],
  filters: CategoryFilters,
): CategoryRow[] {
  const search = filters.search.trim().toLowerCase();
  return rows.filter((row) => {
    if (search) {
      const haystack = [
        row.name,
        row.description ?? "",
        row.defaultDepartmentName ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    if (filters.status) {
      const status: CategoryStatus = row.active ? "ACTIVE" : "INACTIVE";
      if (status !== filters.status) return false;
    }
    return true;
  });
}

export function hasActiveCategoryFilters(filters: CategoryFilters): boolean {
  return filters.search.trim() !== "" || filters.status !== "";
}

function compareText(left: string, right: string): number {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

function dateValue(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

export const CATEGORY_SORTABLE_COLUMNS = [
  "name",
  "ticketCount",
  "status",
  "createdAt",
] as const;

export function sortCategoryRows(
  rows: readonly CategoryRow[],
  sortBy: string | null,
  direction: SortDirection,
): CategoryRow[] {
  const sign = direction === "ASC" ? 1 : -1;
  return [...rows].sort((left, right) => {
    let delta = 0;
    switch (sortBy) {
      case "ticketCount":
        delta = left.ticketCount - right.ticketCount;
        break;
      case "status":
        delta = compareText(
          left.active ? "ACTIVE" : "INACTIVE",
          right.active ? "ACTIVE" : "INACTIVE",
        );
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

export interface CategoryFormValues {
  name: string;
  description: string;
  defaultDepartmentId: string;
  status: CategoryStatus;
}

export const DEFAULT_CATEGORY_FORM_VALUES: CategoryFormValues = {
  name: "",
  description: "",
  defaultDepartmentId: "",
  status: "ACTIVE",
};

export type CategoryFormField = keyof CategoryFormValues;

export interface CategoryValidationContext {
  existing: readonly Pick<CategoryRow, "id" | "name">[];
  editingId?: number;
}

export function validateCategoryForm(
  values: CategoryFormValues,
  { existing, editingId }: CategoryValidationContext,
): Partial<Record<CategoryFormField, string>> {
  const errors: Partial<Record<CategoryFormField, string>> = {};
  const others = existing.filter((row) => row.id !== editingId);
  const name = values.name.trim();

  if (!name) {
    errors.name = "Category name is required.";
  } else if (name.length > 100) {
    errors.name = "Category name must be 100 characters or fewer.";
  } else if (
    others.some(
      (row) =>
        row.name.localeCompare(name, undefined, { sensitivity: "base" }) === 0,
    )
  ) {
    errors.name = "A category with this name already exists.";
  }

  if (values.description.trim().length > 500) {
    errors.description = "Description must be 500 characters or fewer.";
  }

  if (
    values.defaultDepartmentId !== "" &&
    !/^[1-9]\d*$/.test(values.defaultDepartmentId)
  ) {
    errors.defaultDepartmentId = "Select a valid department.";
  }

  return errors;
}

export function toCategoryPayload(
  values: CategoryFormValues,
): CategoryRequest {
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    description: description || undefined,
    defaultDepartmentId:
      values.defaultDepartmentId === ""
        ? null
        : Number(values.defaultDepartmentId),
    active: values.status === "ACTIVE",
  };
}

const FORM_FIELDS: ReadonlySet<string> = new Set([
  "name",
  "description",
  "defaultDepartmentId",
  "status",
]);

export interface CategoryServerErrors {
  fieldErrors: Partial<Record<CategoryFormField, string>>;
  message: string;
}

export function mapCategoryServerError(
  error: unknown,
): CategoryServerErrors {
  const normalized = toApiError(error);
  const rawMessage = normalized.message.trim();
  if (rawMessage && /already exists/i.test(rawMessage)) {
    return { fieldErrors: { name: rawMessage }, message: rawMessage };
  }

  const fieldErrors: Partial<Record<CategoryFormField, string>> = {};
  for (const [field, message] of Object.entries(normalized.fieldErrors)) {
    const mappedField = field === "active" ? "status" : field;
    if (FORM_FIELDS.has(mappedField) && message.trim()) {
      fieldErrors[mappedField as CategoryFormField] = message;
    }
  }

  return { fieldErrors, message: normalized.message };
}
