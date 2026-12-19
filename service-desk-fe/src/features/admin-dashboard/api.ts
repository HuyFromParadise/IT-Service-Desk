import { api } from "@/lib/axios";
import type {
  AdminDashboardResponse,
  AuditLogResponse,
  Page,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

const PAGE_SIZE = 100;

/** System-wide counters and SLA snapshot from `GET /api/dashboard/admin`. */
export async function getAdminDashboard(
  options: { signal?: AbortSignal } = {},
): Promise<AdminDashboardResponse> {
  const { data } = await api.get<AdminDashboardResponse>("/dashboard/admin", {
    ...(options.signal ? { signal: options.signal } : {}),
  });
  return data;
}

async function getAdminTicketsPage(
  page: number,
  signal?: AbortSignal,
): Promise<Page<TicketResponse>> {
  const { data } = await api.get<Page<TicketResponse>>("/tickets", {
    params: {
      page,
      size: PAGE_SIZE,
      sortBy: "createdAt",
      direction: "DESC",
    },
    ...(signal ? { signal } : {}),
  });
  return data;
}

/**
 * Every ticket in the system across all pages. Admins are system-wide, so
 * ticket-derived cards, charts, alerts and exports all share this list.
 */
export async function getAdminTickets(
  options: { signal?: AbortSignal } = {},
): Promise<TicketResponse[]> {
  const first = await getAdminTicketsPage(0, options.signal);
  const totalPages = Math.max(1, first.totalPages);
  // Dedupe by id: concurrent changes between page requests can repeat rows
  // across pages and would otherwise double-count cards, charts and alerts.
  const tickets = new Map<number, TicketResponse>();
  for (const ticket of first.content) tickets.set(ticket.id, ticket);

  for (let page = 1; page < totalPages; page += 1) {
    const next = await getAdminTicketsPage(page, options.signal);
    for (const ticket of next.content) tickets.set(ticket.id, ticket);
  }

  return [...tickets.values()];
}

async function getAdminUsersPage(
  page: number,
  signal?: AbortSignal,
): Promise<Page<UserDetailResponse>> {
  const { data } = await api.get<Page<UserDetailResponse>>("/users", {
    params: { page, size: PAGE_SIZE },
    ...(signal ? { signal } : {}),
  });
  return data;
}

/**
 * Every user across all pages. Used for the active-users card and to resolve
 * actor names in the admin audit log (which only carries a userId).
 */
export async function getAdminUsers(
  options: { signal?: AbortSignal } = {},
): Promise<UserDetailResponse[]> {
  const first = await getAdminUsersPage(0, options.signal);
  const totalPages = Math.max(1, first.totalPages);
  const users = new Map<number, UserDetailResponse>();
  for (const user of first.content) users.set(user.id, user);

  for (let page = 1; page < totalPages; page += 1) {
    const next = await getAdminUsersPage(page, options.signal);
    for (const user of next.content) users.set(user.id, user);
  }

  return [...users.values()];
}

/** Most recent audit entries for the dashboard activities table. */
export async function getRecentAdminActivities(
  options: { signal?: AbortSignal } = {},
): Promise<AuditLogResponse[]> {
  const { data } = await api.get<Page<AuditLogResponse>>("/admin/audit-logs", {
    params: { page: 0, size: 10 },
    ...(options.signal ? { signal: options.signal } : {}),
  });
  return data.content;
}
