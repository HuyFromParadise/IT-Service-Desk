import { api } from "@/lib/axios";
import type {
  AttachmentResponse,
  CategoryResponse,
  CreateTicketRequest,
  TicketResponse,
} from "@/types/api";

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
