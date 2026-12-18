import type { TicketStatus } from "@/constants/ticket";
import type { TicketHistoryResponse } from "@/types/api";

export interface TicketActionAvailability {
  canComment: boolean;
  canUpload: boolean;
  canReplyToAgent: boolean;
  canConfirmResolution: boolean;
  canReopen: boolean;
  canClose: boolean;
  canShowFeedback: boolean;
}

/**
 * Employee actions mirror the backend workflow validator: comments/uploads
 * are blocked on terminal tickets, reopening/closing require RESOLVED, and
 * replying to an agent is highlighted while waiting on the employee.
 */
export function getTicketActionAvailability(
  status: TicketStatus,
): TicketActionAvailability {
  const terminal = status === "CLOSED" || status === "CANCELLED";
  const resolved = status === "RESOLVED";

  return {
    canComment: !terminal,
    canUpload: !terminal,
    canReplyToAgent: status === "WAITING_FOR_EMPLOYEE",
    canConfirmResolution: resolved,
    canReopen: resolved,
    canClose: resolved,
    canShowFeedback: resolved || status === "CLOSED",
  };
}

const COMMENT_EDIT_TOLERANCE_MS = 1000;

export function isCommentEdited(comment: {
  createdAt: string;
  updatedAt: string;
}): boolean {
  const created = Date.parse(comment.createdAt);
  const updated = Date.parse(comment.updatedAt);
  if (Number.isNaN(created) || Number.isNaN(updated)) return false;
  return updated - created > COMMENT_EDIT_TOLERANCE_MS;
}

export interface AssignmentInfo {
  agentName: string | null;
  assignedByName: string | null;
  assignedAt: string;
}

export function getAssignmentInfo(
  history: readonly TicketHistoryResponse[],
): AssignmentInfo | null {
  let latest: TicketHistoryResponse | null = null;

  for (const entry of history) {
    if (entry.actionType === "ASSIGNED" || entry.actionType === "REASSIGNED") {
      if (!latest || Date.parse(entry.createdAt) >= Date.parse(latest.createdAt)) {
        latest = entry;
      }
    }
  }

  if (!latest) return null;

  return {
    agentName: latest.newValue,
    assignedByName: latest.changedByName,
    assignedAt: latest.createdAt,
  };
}

/** Preserve list filters/page/sort while leaving the detail view. */
export function buildMyRequestsBackHref(search: string): string {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  params.delete("ticket");
  params.delete("action");
  const query = params.toString();
  return `/employee/my-requests${query ? `?${query}` : ""}`;
}

const POSITIVE_INTEGER = /^[1-9]\d*$/;

export function parseTicketId(search: string): number | null {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const raw = params.get("ticket");
  if (!raw || !POSITIVE_INTEGER.test(raw)) return null;
  return Number(raw);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
