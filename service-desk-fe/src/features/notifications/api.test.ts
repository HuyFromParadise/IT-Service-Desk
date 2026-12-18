import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationResponse, Page } from "@/types/api";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
}));

vi.mock("@/lib/axios", () => ({
  api: { get: mocks.get, patch: mocks.patch },
}));

import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "./api";

function notification(
  id: number,
  isRead = false,
): NotificationResponse {
  return {
    id,
    userId: 7,
    ticketId: 11,
    ticketNumber: "SD-1011",
    title: `Notification ${id}`,
    message: "An agent replied to your ticket.",
    type: "COMMENT_ADDED",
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

describe("notifications api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("loads the newest notification page with explicit pagination", async () => {
    const result = page([notification(1)]);
    mocks.get.mockResolvedValueOnce({ data: result });

    await expect(getNotifications({ page: 0, size: 100 })).resolves.toEqual(
      result,
    );
    expect(mocks.get).toHaveBeenCalledWith("/notifications", {
      params: { page: 0, size: 100, sort: "createdAt,DESC" },
    });
  });

  it("loads the unread count", async () => {
    mocks.get.mockResolvedValueOnce({ data: { unreadCount: 4 } });

    await expect(getUnreadNotificationCount()).resolves.toBe(4);
    expect(mocks.get).toHaveBeenCalledWith("/notifications/unread-count");
  });

  it("marks one notification as read", async () => {
    const updated = notification(3, true);
    mocks.patch.mockResolvedValueOnce({ data: updated });

    await expect(markNotificationRead(3)).resolves.toEqual(updated);
    expect(mocks.patch).toHaveBeenCalledWith("/notifications/3/read");
  });

  it("marks every notification as read", async () => {
    mocks.patch.mockResolvedValueOnce({ data: undefined });

    await expect(markAllNotificationsRead()).resolves.toBeUndefined();
    expect(mocks.patch).toHaveBeenCalledWith("/notifications/read-all");
  });
});
