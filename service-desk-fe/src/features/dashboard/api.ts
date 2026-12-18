import { api } from "@/lib/axios";
import type {
  AgentDashboardResponse,
  EmployeeDashboardResponse,
  Page,
  TicketResponse,
} from "@/types/api";

const MY_TICKETS_PAGE_SIZE = 100;

/** Summary counts and recent activity from `GET /api/dashboard/employee`. */
export async function getEmployeeDashboard(): Promise<EmployeeDashboardResponse> {
  const { data } = await api.get<EmployeeDashboardResponse>(
    "/dashboard/employee",
  );
  return data;
}

async function getMyTicketsPage(
  page: number,
): Promise<Page<TicketResponse>> {
  const { data } = await api.get<Page<TicketResponse>>("/tickets/my", {
    params: {
      page,
      size: MY_TICKETS_PAGE_SIZE,
      sortBy: "updatedAt",
      direction: "DESC",
    },
  });
  return data;
}

/**
 * The dashboard summary has no per-status breakdown or recent ticket list,
 * so fetch every page of the employee's own tickets (server caps size at
 * 100) and let the view derive counts and the recent 5 rows.
 */
export async function getMyDashboardTickets(): Promise<TicketResponse[]> {
  const first = await getMyTicketsPage(0);
  const totalPages = Math.max(1, first.totalPages);

  if (totalPages === 1) return first.content;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      getMyTicketsPage(index + 1),
    ),
  );

  return [...first.content, ...rest.flatMap((page) => page.content)];
}

/** Summary counts from `GET /api/dashboard/agent`. */
export async function getAgentDashboard(): Promise<AgentDashboardResponse> {
  const { data } = await api.get<AgentDashboardResponse>("/dashboard/agent");
  return data;
}

async function getAssignedTicketsPage(
  page: number,
): Promise<Page<TicketResponse>> {
  const { data } = await api.get<Page<TicketResponse>>(
    "/tickets/assigned-to-me",
    {
      params: {
        page,
        size: MY_TICKETS_PAGE_SIZE,
        sortBy: "createdAt",
        direction: "DESC",
      },
    },
  );
  return data;
}

/**
 * Every ticket assigned to the current agent across all pages; the view
 * derives cards, charts, the pending table and alerts from this list.
 */
export async function getAssignedDashboardTickets(): Promise<TicketResponse[]> {
  const first = await getAssignedTicketsPage(0);
  const totalPages = Math.max(1, first.totalPages);

  if (totalPages === 1) return first.content;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      getAssignedTicketsPage(index + 1),
    ),
  );

  return [...first.content, ...rest.flatMap((page) => page.content)];
}
