import { describe, expect, it } from "vitest";
import type {
  NotificationResponse,
  NotificationType,
  Page,
} from "@/types/api";
import {
  getNotificationTicketHref,
  getNotificationTypeLabel,
  getUnreadCountAfterMarkRead,
  markAllReadInPage,
  markReadInPage,
  mergeRecentPage,
  prependNotificationToPage,
  reconcileNotificationListPage,
} from "./model";

function notification(
  id: number,
  isRead = false,
  type: NotificationType = "COMMENT_ADDED",
): NotificationResponse {
  return {
    id,
    userId: 7,
    ticketId: 11,
    ticketNumber: "SD-1011",
    title: `Notification ${id}`,
    message: "Message",
    type,
    isRead,
    createdAt: "2026-12-18T10:00:00.000Z",
  };
}

function page(items: NotificationResponse[]): Page<NotificationResponse> {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: 100,
    first: true,
    last: true,
    numberOfElements: items.length,
    empty: items.length === 0,
  };
}

describe("getNotificationTicketHref", () => {
  it("links each role to its ticket workspace", () => {
    expect(getNotificationTicketHref("EMPLOYEE", 11)).toBe(
      "/employee/my-requests?ticket=11",
    );
    expect(getNotificationTicketHref("AGENT", 11)).toBe(
      "/agent/my-tickets?ticket=11",
    );
    expect(getNotificationTicketHref("MANAGER", 11)).toBe(
      "/manager/tickets?ticket=11",
    );
    expect(getNotificationTicketHref("ADMIN", 11)).toBe(
      "/admin/tickets?ticket=11",
    );
  });

  it("returns null when the notification is not tied to a ticket", () => {
    expect(getNotificationTicketHref("EMPLOYEE", null)).toBeNull();
  });
});

describe("getNotificationTypeLabel", () => {
  it("labels every backend notification type", () => {
    const expected: Record<NotificationType, string> = {
      TICKET_CREATED: "Ticket created",
      TICKET_ASSIGNED: "Ticket assigned",
      STATUS_CHANGED: "Status changed",
      COMMENT_ADDED: "New reply",
      SLA_WARNING: "SLA warning",
      SLA_BREACHED: "SLA breached",
    };

    for (const [type, label] of Object.entries(expected)) {
      expect(getNotificationTypeLabel(type as NotificationType)).toBe(label);
    }
  });
});

describe("optimistic page updates", () => {
  it("marks only the selected notification read without mutating the cached page", () => {
    const original = page([notification(1), notification(2, true)]);

    const updated = markReadInPage(original, 1);

    expect(updated.content.map((item) => item.isRead)).toEqual([true, true]);
    expect(original.content[0].isRead).toBe(false);
    expect(markReadInPage(original, 999)).toBe(original);
  });

  it("uses the server response when it is available", () => {
    const original = page([notification(1)]);
    const server = { ...notification(1, true), title: "Server title" };

    expect(markReadInPage(original, 1, server).content[0]).toEqual(server);
  });

  it("marks all notifications read without changing page metadata", () => {
    const original = page([notification(1), notification(2, true)]);

    const updated = markAllReadInPage(original);

    expect(updated.content.every((item) => item.isRead)).toBe(true);
    expect(updated.totalElements).toBe(original.totalElements);
    expect(original.content[0].isRead).toBe(false);
  });

  it("decrements unread only when the selected notification was unread", () => {
    expect(getUnreadCountAfterMarkRead(4, true)).toBe(3);
    expect(getUnreadCountAfterMarkRead(4, false)).toBe(4);
    expect(getUnreadCountAfterMarkRead(0, true)).toBe(0);
  });
});

describe("polling cache reconciliation", () => {
  it("preserves a locally read flag when a stale poll still reports unread", () => {
    const current = page([notification(1, true), notification(2)]);
    const incoming = page([
      notification(1, false),
      notification(2, false),
      notification(3, false),
    ]);

    const merged = mergeRecentPage(current, incoming);

    expect(merged.content.map((item) => [item.id, item.isRead])).toEqual([
      [1, true],
      [2, false],
      [3, false],
    ]);
    expect(incoming.content[0].isRead).toBe(false);
    expect(mergeRecentPage(undefined, incoming)).toBe(incoming);

    const readLocally = mergeRecentPage(
      undefined,
      page([notification(4)]),
      new Set([4]),
    );
    expect(readLocally.content[0].isRead).toBe(true);
  });

  it("reconciles a polled recent slice into the full list", () => {
    const current = page([
      notification(1, true),
      notification(2),
      notification(3),
    ]);
    const incoming = [
      notification(4),
      notification(1, false),
      notification(2),
      notification(3),
    ];

    const merged = reconcileNotificationListPage(current, incoming);

    expect(merged.content.map((item) => [item.id, item.isRead])).toEqual([
      [4, false],
      [1, true],
      [2, false],
      [3, false],
    ]);
    expect(merged.totalElements).toBe(4);
    expect(merged.content).toHaveLength(4);
  });

  it("reconciles missing entries even after they were already seen", () => {
    const stale = page([notification(1)]);
    const merged = reconcileNotificationListPage(stale, [
      notification(5),
      notification(1),
    ]);

    expect(merged.content.map((item) => item.id)).toEqual([5, 1]);
    expect(merged.totalElements).toBe(2);
  });

  it("applies local read overrides during list reconciliation", () => {
    const merged = reconcileNotificationListPage(
      page([notification(1)]),
      [notification(1, false)],
      new Set([1]),
    );

    expect(merged.content[0].isRead).toBe(true);
  });

  it("prepends a new notification to the full list and updates page metadata", () => {
    const original = page([notification(2), notification(1)]);
    const arrived = notification(3);

    const updated = prependNotificationToPage(original, arrived);

    expect(updated.content.map((item) => item.id)).toEqual([3, 2, 1]);
    expect(updated.totalElements).toBe(3);
    expect(updated.numberOfElements).toBe(3);
    expect(updated.empty).toBe(false);
    expect(original.content.map((item) => item.id)).toEqual([2, 1]);
  });

  it("replaces an existing notification instead of duplicating it", () => {
    const original = page([notification(2), notification(1)]);
    const server = { ...notification(2, true), title: "Updated title" };

    const updated = prependNotificationToPage(original, server);

    expect(updated.content).toHaveLength(2);
    expect(updated.content[0]).toEqual(server);
  });

  it("trims the page content to the page size when prepending", () => {
    const original = { ...page([notification(2), notification(1)]), size: 2 };

    const updated = prependNotificationToPage(original, notification(3));

    expect(updated.content.map((item) => item.id)).toEqual([3, 2]);
    expect(updated.totalElements).toBe(3);
    expect(updated.numberOfElements).toBe(2);
  });
});
