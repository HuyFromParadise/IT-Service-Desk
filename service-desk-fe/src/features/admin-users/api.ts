import { api } from "@/lib/axios";
import type {
  ApiRole,
  AuditLogResponse,
  CreateUserRequest,
  DepartmentResponse,
  Page,
  UpdateUserRequest,
  UserDetailResponse,
  UserStatus,
} from "@/types/api";

const PAGE_SIZE = 100;
const USER_LOG_SIZE = 20;

interface RequestOptions {
  signal?: AbortSignal;
}

async function getUsersPage(
  page: number,
  signal?: AbortSignal,
): Promise<Page<UserDetailResponse>> {
  const { data } = await api.get<Page<UserDetailResponse>>("/users", {
    params: {
      page,
      size: PAGE_SIZE,
      sort: "id,ASC",
    },
    signal,
  });
  return data;
}

/**
 * Every user across all pages. The backend user list has no filter or search
 * parameters, so list filters, summary cards and the last-admin guard operate
 * on the complete set.
 */
export async function getAdminUsers(
  options: RequestOptions = {},
): Promise<UserDetailResponse[]> {
  const first = await getUsersPage(0, options.signal);
  const totalPages = Math.max(1, first.totalPages);
  const users = new Map<number, UserDetailResponse>();
  for (const user of first.content) users.set(user.id, user);

  for (let page = 1; page < totalPages; page += 1) {
    const next = await getUsersPage(page, options.signal);
    for (const user of next.content) users.set(user.id, user);
  }

  return [...users.values()];
}

/** `GET /api/users/{id}` — admin can read any user. */
export async function getAdminUser(
  id: number,
  options: RequestOptions = {},
): Promise<UserDetailResponse> {
  const { data } = await api.get<UserDetailResponse>(`/users/${id}`, {
    signal: options.signal,
  });
  return data;
}

/** `GET /api/departments` — used for user filters and department changes. */
export async function getDepartments(
  options: RequestOptions = {},
): Promise<DepartmentResponse[]> {
  const { data } = await api.get<DepartmentResponse[]>("/departments", {
    signal: options.signal,
  });
  return data;
}

async function getAuditLogsPage(
  page: number,
  options: {
    signal?: AbortSignal;
    userId?: number;
    entityType?: string;
    entityId?: number;
  },
): Promise<Page<AuditLogResponse>> {
  const { data } = await api.get<Page<AuditLogResponse>>("/admin/audit-logs", {
    params: {
      page,
      size: PAGE_SIZE,
      ...(options.userId !== undefined ? { userId: options.userId } : {}),
      ...(options.entityType !== undefined
        ? { entityType: options.entityType }
        : {}),
      ...(options.entityId !== undefined
        ? { entityId: options.entityId }
        : {}),
    },
    signal: options.signal,
  });
  return data;
}

/**
 * Every audit entry across all pages. Used on the user list to derive account
 * creation dates and last-login timestamps (the user DTO has neither).
 */
export async function getAllAuditLogs(
  options: RequestOptions = {},
): Promise<AuditLogResponse[]> {
  const first = await getAuditLogsPage(0, options);
  const totalPages = Math.max(1, first.totalPages);
  const logs = new Map<number, AuditLogResponse>();
  for (const log of first.content) logs.set(log.id, log);

  for (let page = 1; page < totalPages; page += 1) {
    const next = await getAuditLogsPage(page, options);
    for (const log of next.content) logs.set(log.id, log);
  }

  return [...logs.values()];
}

/**
 * Recent activity for one user. Backend filtering accepts either `userId`
 * (actions performed by the user, e.g. logins) or `entityType` + `entityId`
 * (actions performed on the user, e.g. role/status changes), never both, so
 * merge both queries and dedupe entries that appear in each.
 */
export async function getRecentUserLogs(
  userId: number,
  options: RequestOptions = {},
): Promise<AuditLogResponse[]> {
  const [actorLogs, entityLogs] = await Promise.all([
    api.get<Page<AuditLogResponse>>("/admin/audit-logs", {
      params: { page: 0, size: USER_LOG_SIZE, userId },
      signal: options.signal,
    }),
    api.get<Page<AuditLogResponse>>("/admin/audit-logs", {
      params: {
        page: 0,
        size: USER_LOG_SIZE,
        entityType: "User",
        entityId: userId,
      },
      signal: options.signal,
    }),
  ]);

  const merged = new Map<number, AuditLogResponse>();
  for (const log of [...actorLogs.data.content, ...entityLogs.data.content]) {
    merged.set(log.id, log);
  }

  return [...merged.values()]
    .sort(
      (left, right) =>
        Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
        right.id - left.id,
    )
    .slice(0, USER_LOG_SIZE);
}

/** `POST /api/users` — create an account with roles and optional department. */
export async function createAdminUser(
  payload: CreateUserRequest,
): Promise<UserDetailResponse> {
  const { data } = await api.post<UserDetailResponse>("/users", payload);
  return data;
}

/** `PUT /api/users/{id}` — update profile fields and department assignment. */
export async function updateAdminUser(
  id: number,
  payload: UpdateUserRequest,
): Promise<UserDetailResponse> {
  const { data } = await api.put<UserDetailResponse>(`/users/${id}`, payload);
  return data;
}

/** `PATCH /api/users/{id}/status` — ACTIVE / INACTIVE / LOCKED. */
export async function updateAdminUserStatus(
  id: number,
  status: UserStatus,
): Promise<UserDetailResponse> {
  const { data } = await api.patch<UserDetailResponse>(`/users/${id}/status`, {
    status,
  });
  return data;
}

/** `PATCH /api/users/{id}/roles` — replaces the user's role set. */
export async function updateAdminUserRoles(
  id: number,
  roles: ApiRole[],
): Promise<UserDetailResponse> {
  const { data } = await api.patch<UserDetailResponse>(`/users/${id}/roles`, {
    roles,
  });
  return data;
}
