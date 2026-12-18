import { api } from "@/lib/axios";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketHistoryResponse,
  TicketResponse,
  TicketStatus,
} from "@/types/api";

export async function getTicket(ticketId: number): Promise<TicketResponse> {
  const { data } = await api.get<TicketResponse>(`/tickets/${ticketId}`);
  return data;
}

export async function getTicketHistory(
  ticketId: number,
): Promise<TicketHistoryResponse[]> {
  const { data } = await api.get<TicketHistoryResponse[]>(
    `/tickets/${ticketId}/history`,
  );
  return data;
}

export async function getTicketComments(
  ticketId: number,
): Promise<CommentResponse[]> {
  const { data } = await api.get<CommentResponse[]>(
    `/tickets/${ticketId}/comments`,
  );
  return data;
}

export async function addTicketComment(
  ticketId: number,
  content: string,
): Promise<CommentResponse> {
  const { data } = await api.post<CommentResponse>(
    `/tickets/${ticketId}/comments`,
    { content: content.trim(), internal: false },
  );
  return data;
}

export async function getTicketAttachments(
  ticketId: number,
): Promise<AttachmentResponse[]> {
  const { data } = await api.get<AttachmentResponse[]>(
    `/tickets/${ticketId}/attachments`,
  );
  return data;
}

/**
 * Attachments are fetched as blobs through the authenticated BFF proxy; a
 * plain anchor href would bypass the session and fail authorization.
 */
export async function downloadTicketAttachment(
  attachmentId: number,
): Promise<Blob> {
  const { data } = await api.get<Blob>(`/attachments/${attachmentId}/download`, {
    responseType: "blob",
  });
  return data;
}

export async function deleteTicketAttachment(
  attachmentId: number,
): Promise<void> {
  await api.delete(`/attachments/${attachmentId}`);
}

export async function closeTicket(
  ticketId: number,
  note?: string,
): Promise<TicketResponse> {
  const { data } = await api.post<TicketResponse>(
    `/tickets/${ticketId}/close`,
    note ? { note } : {},
  );
  return data;
}

export async function reopenTicket(
  ticketId: number,
  reason: string,
): Promise<TicketResponse> {
  const { data } = await api.post<TicketResponse>(
    `/tickets/${ticketId}/reopen`,
    { reason: reason.trim() },
  );
  return data;
}

export async function changeTicketStatus(
  ticketId: number,
  status: TicketStatus,
  note?: string,
): Promise<TicketResponse> {
  const { data } = await api.patch<TicketResponse>(
    `/tickets/${ticketId}/status`,
    note ? { status, note } : { status },
  );
  return data;
}
