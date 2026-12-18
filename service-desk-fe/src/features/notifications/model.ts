import type { AppRole } from "@/lib/permissions";
import type {
  NotificationResponse,
  NotificationType,
  Page,
} from "@/types/api";

const TICKET_AREAS: Record<AppRole, string> = {
  EMPLOYEE: "/employee/my-requests",
  AGENT: "/agent/my-tickets",
  MANAGER: "/manager/tickets",
  ADMIN: "/admin/tickets",
};

export function getNotificationTicketHref(
  role: AppRole,
  ticketId: number | null,
): string | null {
  if (ticketId === null) return null;
  return `${TICKET_AREAS[role]}?ticket=${ticketId}`;
}

const TYPE_LABELS: Record<NotificationType, string> = {
  TICKET_CREATED: "Ticket created",
  TICKET_ASSIGNED: "Ticket assigned",
  STATUS_CHANGED: "Status changed",
  COMMENT_ADDED: "New reply",
  SLA_WARNING: "SLA warning",
  SLA_BREACHED: "SLA breached",
};

export function getNotificationTypeLabel(type: NotificationType): string {
  return TYPE_LABELS[type];
}

/** Immutable cache update shared by the full page and the bell preview. */
export function markReadInPage(
  page: Page<NotificationResponse>,
  notificationId: number,
  serverNotification?: NotificationResponse,
): Page<NotificationResponse> {
  if (!page.content.some((item) => item.id === notificationId)) return page;

  return {
    ...page,
    content: page.content.map((item) =>
      item.id === notificationId
        ? (serverNotification ?? { ...item, isRead: true })
        : item,
    ),
  };
}

export function markAllReadInPage(
  page: Page<NotificationResponse>,
): Page<NotificationResponse> {
  return {
    ...page,
    content: page.content.map((item) => ({ ...item, isRead: true })),
  };
}

export function getUnreadCountAfterMarkRead(
  currentCount: number,
  wasUnread: boolean,
): number {
  return Math.max(0, currentCount - (wasUnread ? 1 : 0));
}
