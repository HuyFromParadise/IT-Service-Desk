import { api } from "@/lib/axios";
import type {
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
