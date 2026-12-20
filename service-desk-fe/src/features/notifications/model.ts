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

function isReadLocally(
  item: NotificationResponse,
  localById: Map<number, NotificationResponse> | undefined,
  locallyReadIds: ReadonlySet<number> | undefined,
): boolean {
  return Boolean(
    item.isRead ||
      localById?.get(item.id)?.isRead ||
      locallyReadIds?.has(item.id),
  );
}

/**
 * Merge a polled recent page over the cached page while preserving a local
 * optimistic read state until the server catches up.
 */
export function mergeRecentPage(
  current: Page<NotificationResponse> | undefined,
  incoming: Page<NotificationResponse>,
  locallyReadIds?: ReadonlySet<number>,
): Page<NotificationResponse> {
  const localById = current
    ? new Map(current.content.map((item) => [item.id, item]))
    : undefined;
  if (!current && (!locallyReadIds || locallyReadIds.size === 0)) {
    return incoming;
  }
  return {
    ...incoming,
    content: incoming.content.map((item) =>
      !item.isRead && isReadLocally(item, localById, locallyReadIds)
        ? { ...item, isRead: true }
        : item,
    ),
  };
}

/**
 * Reconcile a polled recent slice into the cached full list. Existing entries
 * are refreshed while preserving optimistic read flags; entries missing from
 * the cache (for example after an older in-flight list response replaced it)
 * are prepended again so seen-ID tracking cannot hide them permanently.
 */
export function reconcileNotificationListPage(
  current: Page<NotificationResponse>,
  incoming: readonly NotificationResponse[],
  locallyReadIds?: ReadonlySet<number>,
): Page<NotificationResponse> {
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const currentIds = new Set(current.content.map((item) => item.id));

  const refreshed = current.content.map((item) => {
    const server = incomingById.get(item.id);
    if (!server) return item;
    const keepLocalRead =
      (item.isRead || locallyReadIds?.has(item.id)) && !server.isRead;
    return keepLocalRead ? { ...server, isRead: true } : server;
  });

  let next: Page<NotificationResponse> = { ...current, content: refreshed };
  const missingNewestFirst = incoming.filter((item) => !currentIds.has(item.id));
  for (const item of [...missingNewestFirst].reverse()) {
    next = prependNotificationToPage(next, item);
  }
  if (locallyReadIds && locallyReadIds.size > 0) {
    next = {
      ...next,
      content: next.content.map((item) =>
        locallyReadIds.has(item.id) && !item.isRead
          ? { ...item, isRead: true }
          : item,
      ),
    };
  }
  return next;
}

/**
 * Prepend a newly arrived notification into the cached full-list page without
 * refetching it. Existing IDs are replaced in place to avoid duplicates.
 */
export function prependNotificationToPage(
  current: Page<NotificationResponse>,
  notification: NotificationResponse,
): Page<NotificationResponse> {
  const existingIndex = current.content.findIndex(
    (item) => item.id === notification.id,
  );
  if (existingIndex >= 0) {
    return {
      ...current,
      content: current.content.map((item, index) =>
        index === existingIndex ? notification : item,
      ),
    };
  }

  const totalElements = current.totalElements + 1;
  const size = current.size > 0 ? current.size : current.content.length + 1;
  const content = [notification, ...current.content].slice(0, size);
  const totalPages = Math.max(1, Math.ceil(totalElements / size));

  return {
    ...current,
    content,
    totalElements,
    totalPages,
    numberOfElements: content.length,
    empty: false,
    first: current.number === 0 ? true : current.first,
    last: current.number >= totalPages - 1,
  };
}
