import { api } from "@/lib/axios";
import type {
  AttachmentResponse,
  CategoryResponse,
  CreateTicketRequest,
  Page,
  TicketResponse,
} from "@/types/api";

const ASSIGNED_PAGE_SIZE = 100;

export async function getCategories(): Promise<CategoryResponse[]> {
  const { data } = await api.get<CategoryResponse[]>("/categories");
  return data;
}

export async function createTicket(
  payload: CreateTicketRequest,
): Promise<TicketResponse> {
  const { data } = await api.post<TicketResponse>("/tickets", payload);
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
        size: ASSIGNED_PAGE_SIZE,
        sortBy: "createdAt",
        direction: "DESC",
      },
    },
  );
  return data;
}

/** Every ticket assigned to the current agent across all pages. */
export async function getMyAssignedTickets(): Promise<TicketResponse[]> {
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

export async function uploadTicketAttachment(
  ticketId: number,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<AttachmentResponse> {
  const body = new FormData();
  body.append("file", file);

  const { data } = await api.post<AttachmentResponse>(
    `/tickets/${ticketId}/attachments`,
    body,
    {
      onUploadProgress: (event) => {
        if (!onProgress) return;
        const total = event.total ?? file.size;
        if (!total) return;
        onProgress(Math.min(100, Math.round((event.loaded / total) * 100)));
      },
    },
  );
  return data;
}
