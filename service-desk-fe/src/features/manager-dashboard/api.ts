import { api } from "@/lib/axios";
import type {
  ManagerDashboardResponse,
  Page,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";

const PAGE_SIZE = 100;

/** Summary counters and agent workload from `GET /api/dashboard/manager`. */
export async function getManagerDashboard(): Promise<ManagerDashboardResponse> {
  const { data } = await api.get<ManagerDashboardResponse>(
    "/dashboard/manager",
  );
  return data;
}

async function getDepartmentTicketsPage(
  page: number,
  signal?: AbortSignal,
): Promise<Page<TicketResponse>> {
  const { data } = await api.get<Page<TicketResponse>>("/tickets/department", {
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
 * Every ticket in the manager's department across all pages. The manager
 * dashboard derives its charts, SLA view and action tables from this list so
 * every widget stays consistent for the selected date range.
 */
export async function getDepartmentTickets(
  options: { signal?: AbortSignal } = {},
): Promise<TicketResponse[]> {
  const first = await getDepartmentTicketsPage(0, options.signal);
  const totalPages = Math.max(1, first.totalPages);
  const tickets = [...first.content];

  // Department size is unbounded; fetch sequentially instead of fanning out
  // one request per page. React Query's signal also cancels stale range loads.
  for (let page = 1; page < totalPages; page += 1) {
    const next = await getDepartmentTicketsPage(page, options.signal);
    tickets.push(...next.content);
  }

  return tickets;
}

/** Active agents in the manager's department for inline assignment. */
export async function getDepartmentAgents(
  departmentId: number,
): Promise<UserDetailResponse[]> {
  const { data } = await api.get<UserDetailResponse[]>(
    `/users/department/${departmentId}/agents`,
    { params: { activeOnly: true } },
  );
  return data;
}

/** Full department agent roster so inactive agents can be shown disabled. */
export async function getDepartmentAgentRoster(
  departmentId: number,
): Promise<UserDetailResponse[]> {
  const { data } = await api.get<UserDetailResponse[]>(
    `/users/department/${departmentId}/agents`,
    { params: { activeOnly: false } },
  );
  return data;
}

/** Assign or reassign a department ticket with an optional audit note. */
export async function assignDepartmentTicket(
  ticketId: number,
  agentId: number,
  note?: string,
): Promise<TicketResponse> {
  const trimmedNote = note?.trim();
  const { data } = await api.patch<TicketResponse>(
    `/tickets/${ticketId}/assign`,
    trimmedNote ? { agentId, note: trimmedNote } : { agentId },
  );
  return data;
}
