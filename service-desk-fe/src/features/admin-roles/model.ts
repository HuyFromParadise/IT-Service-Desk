import { API_ROLES, type ApiRole, type UserDetailResponse } from "@/types/api";
import { USER_ROLE_LABELS } from "@/features/admin-users/model";

export const ROLE_DESCRIPTIONS: Record<ApiRole, string> = {
  ROLE_USER:
    "Base account role. Grants self-service access only; assign a more specific role for day-to-day work.",
  ROLE_EMPLOYEE:
    "Employee self-service: create requests, follow their progress and comment on owned tickets.",
  ROLE_AGENT:
    "Support agent: work the department queue, update tickets and resolve assigned requests.",
  ROLE_MANAGER:
    "Department manager: oversee department tickets, agents, SLA performance and reports.",
  ROLE_ADMIN:
    "System administrator: manage users, roles, departments, categories, SLA policies and settings.",
};

export interface PermissionGroup {
  id: string;
  label: string;
}

/** Permission groups from ADM-03. Static until the backend exposes permissions. */
export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  { id: "user-management", label: "User Management" },
  { id: "department-management", label: "Department Management" },
  { id: "ticket-management", label: "Ticket Management" },
  { id: "ticket-assignment", label: "Ticket Assignment" },
  { id: "ticket-status-management", label: "Ticket Status Management" },
  { id: "comment-management", label: "Comment Management" },
  { id: "attachment-management", label: "Attachment Management" },
  { id: "sla-management", label: "SLA Management" },
  { id: "dashboard-access", label: "Dashboard Access" },
  { id: "audit-log-access", label: "Audit Log Access" },
  { id: "system-settings", label: "System Settings" },
] as const;

export type PermissionGroupId =
  (typeof PERMISSION_GROUPS)[number]["id"];

const ALL_PERMISSIONS = PERMISSION_GROUPS.map((group) => group.id);

/**
 * Reference mapping only. The backend has no role/permission data model yet,
 * so this matrix must never be presented as server-enforced authorization.
 */
export const ROLE_PERMISSIONS: Record<ApiRole, readonly PermissionGroupId[]> = {
  ROLE_USER: ["comment-management", "attachment-management"],
  ROLE_EMPLOYEE: [
    "ticket-management",
    "comment-management",
    "attachment-management",
    "dashboard-access",
  ],
  ROLE_AGENT: [
    "ticket-management",
    "ticket-status-management",
    "comment-management",
    "attachment-management",
    "dashboard-access",
  ],
  ROLE_MANAGER: [
    "ticket-management",
    "ticket-assignment",
    "ticket-status-management",
    "comment-management",
    "attachment-management",
    "sla-management",
    "dashboard-access",
  ],
  ROLE_ADMIN: ALL_PERMISSIONS,
};

export function roleHasPermission(
  role: ApiRole,
  groupId: string,
): boolean {
  return ROLE_PERMISSIONS[role].includes(groupId as PermissionGroupId);
}

export function isApiRole(value: unknown): value is ApiRole {
  return (
    typeof value === "string" &&
    (API_ROLES as readonly string[]).includes(value)
  );
}

export interface RoleRow {
  role: ApiRole;
  label: string;
  description: string;
  assignedCount: number;
  /** The backend does not expose role creation timestamps. */
  createdAt: null;
}

export function buildRoleRows(
  users: readonly UserDetailResponse[],
): RoleRow[] {
  return API_ROLES.map((role) => ({
    role,
    label: USER_ROLE_LABELS[role] ?? role,
    description: ROLE_DESCRIPTIONS[role],
    assignedCount: users.filter((user) => user.roles.includes(role)).length,
    createdAt: null,
  }));
}

export function getRoleAssignedUsers(
  users: readonly UserDetailResponse[],
  role: ApiRole,
): UserDetailResponse[] {
  return users
    .filter((user) => user.roles.includes(role))
    .sort(
      (left, right) =>
        left.fullName.localeCompare(right.fullName, undefined, {
          sensitivity: "base",
        }) || left.id - right.id,
    );
}
