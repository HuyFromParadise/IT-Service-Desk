import { api } from "@/lib/axios";
import type { Page, TicketResponse } from "@/types/api";

const ALL_TICKETS_PAGE_SIZE = 100;

async function getTicketsPage(page: number): Promise<Page<TicketResponse>> {
  const { data } = await api.get<Page<TicketResponse>>("/tickets", {
    params: {
      page,
      size: ALL_TICKETS_PAGE_SIZE,
      sortBy: "updatedAt",
      direction: "DESC",
    },
  });
  return data;
}

/**
 * The backend `/tickets` search is role-scoped, so for an employee it returns
 * only their own requests. Fetch every page so summary counts, client-side
 * filters and URL-backed pagination all operate on the complete list.
 */
export async function getMyTickets(): Promise<TicketResponse[]> {
  const first = await getTicketsPage(0);
  const totalPages = Math.max(1, first.totalPages);

  if (totalPages === 1) return first.content;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      getTicketsPage(index + 1),
    ),
  );

  return [...first.content, ...rest.flatMap((page) => page.content)];
}
