import type {
  DepartmentPreferences,
  DepartmentStatus,
} from "./model";

export const DEPARTMENT_CODES_STORAGE_KEY =
  "servicedesk.admin-departments.codes.v1";
export const DEPARTMENT_STATUSES_STORAGE_KEY =
  "servicedesk.admin-departments.statuses.v1";

export const EMPTY_DEPARTMENT_PREFERENCES: DepartmentPreferences = {
  codes: {},
  statuses: {},
};

function readJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Browser-local overrides for fields the backend does not persist yet.
 * Never store tokens, credentials or personal data here.
 */
export function readDepartmentPreferences(): DepartmentPreferences {
  const codes: Record<string, string> = {};
  const statuses: Record<string, DepartmentStatus> = {};

  const rawCodes = readJson(DEPARTMENT_CODES_STORAGE_KEY);
  if (rawCodes && typeof rawCodes === "object" && !Array.isArray(rawCodes)) {
    for (const [id, value] of Object.entries(rawCodes)) {
      if (typeof value === "string" && value.trim()) {
        codes[id] = value.trim().toUpperCase();
      }
    }
  }

  const rawStatuses = readJson(DEPARTMENT_STATUSES_STORAGE_KEY);
  if (
    rawStatuses &&
    typeof rawStatuses === "object" &&
    !Array.isArray(rawStatuses)
  ) {
    for (const [id, value] of Object.entries(rawStatuses)) {
      if (value === "ACTIVE" || value === "INACTIVE") {
        statuses[id] = value;
      }
    }
  }

  return { codes, statuses };
}

export function writeDepartmentPreferences(
  preferences: DepartmentPreferences,
): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      DEPARTMENT_CODES_STORAGE_KEY,
      JSON.stringify(preferences.codes),
    );
    window.localStorage.setItem(
      DEPARTMENT_STATUSES_STORAGE_KEY,
      JSON.stringify(preferences.statuses),
    );
    return true;
  } catch {
    return false;
  }
}
