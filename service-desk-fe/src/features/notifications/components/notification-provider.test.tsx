import { QueryClient, QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationResponse, Page } from "@/types/api";
import { REALTIME_VISIBLE_INTERVAL_MS } from "@/lib/realtime";
import {
  notificationKeys,
  useNotificationActions,
} from "../use-notification-actions";
import { NotificationBell } from "./notification-bell";
import { NotificationProvider } from "./notification-provider";

const mocks = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("../api", () => ({
  getNotifications: mocks.getNotifications,
  getUnreadNotificationCount: mocks.getUnreadNotificationCount,
  markNotificationRead: mocks.markNotificationRead,
  markAllNotificationsRead: mocks.markAllNotificationsRead,
}));

vi.mock("sonner", () => ({
  toast: mocks.toast,
}));

function notification(
  id: number,
  overrides: Partial<NotificationResponse> = {},
): NotificationResponse {
  return {
    id,
    userId: 7,
    ticketId: 20 + id,
    ticketNumber: `TKT-${id}`,
    title: `Notification ${id}`,
    message: `Message ${id}`,
    type: "TICKET_ASSIGNED",
    isRead: false,
    createdAt: new Date(Date.UTC(2026, 11, 20, 10, id)).toISOString(),
    ...overrides,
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

function pageWithSize(
  items: NotificationResponse[],
  options: {
    number: number;
    size: number;
    totalElements: number;
    totalPages: number;
  },
): Page<NotificationResponse> {
  return {
    content: items,
    totalElements: options.totalElements,
    totalPages: options.totalPages,
    number: options.number,
    size: options.size,
    first: options.number === 0,
    last: options.number >= options.totalPages - 1,
    numberOfElements: items.length,
    empty: items.length === 0,
  };
}

function MarkReadButton({
  notification: target,
}: {
  notification: NotificationResponse;
}) {
  const { markReadMutation } = useNotificationActions();
  return (
    <button type="button" onClick={() => markReadMutation.mutate(target)}>
      Mark read
    </button>
  );
}

function makeClient(initial?: {
  recent?: Page<NotificationResponse>;
  list?: Page<NotificationResponse>;
  unreadCount?: number;
}) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  });
  if (initial?.recent) {
    client.setQueryData(notificationKeys.recent, initial.recent);
  }
  if (initial?.list) {
    client.setQueryData(notificationKeys.list, initial.list);
  }
  if (initial?.unreadCount !== undefined) {
    client.setQueryData(notificationKeys.unreadCount, initial.unreadCount);
  }
  return client;
}

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe("NotificationProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Query notifications default to setTimeout(0), which fake timers capture
    // only when explicitly advanced; microtasks keep assertions deterministic.
    notifyManager.setScheduler(queueMicrotask);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("toasts a new unread notification once and updates badge and caches without refetching", async () => {
    const existing = notification(1, { title: "Existing notification" });
    const arrived = notification(10, {
      title: "You have a new assignment",
      message: "Grace assigned a ticket to you.",
    });

    mocks.getNotifications.mockResolvedValue(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValue(1);

    const client = makeClient({
      recent: page([existing]),
      list: page([existing]),
      unreadCount: 1,
    });

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <NotificationBell role="AGENT" />
        </NotificationProvider>
      </QueryClientProvider>,
    );

    await flush();
    expect(
      screen.getByRole("button", { name: "Notifications, 1 unread" }),
    ).toBeInTheDocument();
    expect(mocks.toast).not.toHaveBeenCalled();

    mocks.getNotifications.mockResolvedValue(page([arrived, existing]));
    mocks.getUnreadNotificationCount.mockResolvedValue(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    await flush();

    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(
      "You have a new assignment",
      expect.objectContaining({
        id: `notification-${arrived.id}`,
        description: "Grace assigned a ticket to you.",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Notifications, 2 unread" }),
    ).toHaveTextContent("2");

    const recent = client.getQueryData<Page<NotificationResponse>>(
      notificationKeys.recent,
    );
    const list = client.getQueryData<Page<NotificationResponse>>(
      notificationKeys.list,
    );
    expect(recent?.content.map((item) => item.id)).toEqual([10, 1]);
    expect(list?.content.map((item) => item.id)).toEqual([10, 1]);
    expect(list?.totalElements).toBe(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Notifications, 2 unread" }),
    ).toHaveTextContent("2");
  });

  it("does not toast existing unread notifications on the first sync", async () => {
    const existing = notification(5, { title: "Already waiting" });
    mocks.getNotifications.mockResolvedValue(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValue(1);
    const client = makeClient();

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <div>Dashboard</div>
        </NotificationProvider>
      </QueryClientProvider>,
    );

    await flush();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(1);
  });

  it("pauses polling while hidden, resumes from 30s background polling, and refetches on reconnect", async () => {
    const existing = notification(1);
    mocks.getNotifications.mockResolvedValue(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValue(1);
    let visibility: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const client = makeClient();

    const { container } = render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <div>Dashboard</div>
        </NotificationProvider>
      </QueryClientProvider>,
    );

    await flush();
    expect(mocks.getNotifications).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    expect(mocks.getNotifications).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(mocks.getNotifications).toHaveBeenCalledTimes(2);

    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(mocks.getNotifications).toHaveBeenCalledTimes(2);

    hasFocus.mockReturnValue(true);
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(mocks.getNotifications).toHaveBeenCalledTimes(3);

    window.dispatchEvent(new Event("online"));
    await flush();
    expect(mocks.getNotifications).toHaveBeenCalledTimes(4);
    expect(container).toHaveTextContent("Dashboard");
  });

  it("does not restore a stale server count when a poll resolves after mark-read", async () => {
    const item = notification(1);
    const readItem = { ...item, isRead: true };
    const client = makeClient({
      recent: page([item]),
      list: page([item]),
      unreadCount: 1,
    });
    mocks.getNotifications.mockResolvedValueOnce(page([item]));
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);
    mocks.markNotificationRead.mockResolvedValue(readItem);

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <MarkReadButton notification={item} />
        </NotificationProvider>
      </QueryClientProvider>,
    );
    await flush();

    let resolvePoll: (value: Page<NotificationResponse>) => void = () => {};
    let resolveCount: (value: number) => void = () => {};
    mocks.getNotifications.mockImplementationOnce(
      () =>
        new Promise<Page<NotificationResponse>>((resolve) => {
          resolvePoll = resolve;
        }),
    );
    mocks.getUnreadNotificationCount.mockImplementationOnce(
      () =>
        new Promise<number>((resolve) => {
          resolveCount = resolve;
        }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark read" }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(0);
    expect(
      client.getQueryData<Page<NotificationResponse>>(notificationKeys.recent)
        ?.content[0].isRead,
    ).toBe(true);

    await act(async () => {
      resolvePoll(page([item]));
      resolveCount(1);
      await Promise.resolve();
    });
    await flush();

    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(0);
    expect(
      client.getQueryData<Page<NotificationResponse>>(notificationKeys.recent)
        ?.content[0].isRead,
    ).toBe(true);
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("adds newly arrived unread notifications while a mark-read mutation is pending", async () => {
    const existing = notification(1);
    const arrived = notification(2);
    const client = makeClient({
      recent: page([existing]),
      list: page([existing]),
      unreadCount: 1,
    });
    mocks.getNotifications.mockResolvedValueOnce(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);
    let resolveMarkRead: (value: NotificationResponse) => void = () => {};
    mocks.markNotificationRead.mockImplementationOnce(
      () =>
        new Promise<NotificationResponse>((resolve) => {
          resolveMarkRead = resolve;
        }),
    );

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <MarkReadButton notification={existing} />
        </NotificationProvider>
      </QueryClientProvider>,
    );
    await flush();

    let resolvePoll: (value: Page<NotificationResponse>) => void = () => {};
    let resolveCount: (value: number) => void = () => {};
    mocks.getNotifications.mockImplementationOnce(
      () =>
        new Promise<Page<NotificationResponse>>((resolve) => {
          resolvePoll = resolve;
        }),
    );
    mocks.getUnreadNotificationCount.mockImplementationOnce(
      () =>
        new Promise<number>((resolve) => {
          resolveCount = resolve;
        }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark read" }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(0);

    await act(async () => {
      resolvePoll(page([arrived, existing]));
      resolveCount(2);
      await Promise.resolve();
    });
    await flush();

    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(1);
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith(
      "Notification 2",
      expect.objectContaining({ id: "notification-2" }),
    );

    await act(async () => {
      resolveMarkRead({ ...existing, isRead: true });
      await Promise.resolve();
    });
    await flush();
  });

  it("preserves an optimistic read flag in recent cache populated by the first poll", async () => {
    const item = notification(2);
    const readItem = { ...item, isRead: true };
    const client = makeClient({ list: page([item]), unreadCount: 1 });
    let resolvePoll: (value: Page<NotificationResponse>) => void = () => {};
    mocks.getNotifications.mockImplementationOnce(
      () =>
        new Promise<Page<NotificationResponse>>((resolve) => {
          resolvePoll = resolve;
        }),
    );
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);
    mocks.markNotificationRead.mockResolvedValue(readItem);

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <MarkReadButton notification={item} />
        </NotificationProvider>
      </QueryClientProvider>,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark read" }));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(0);

    await act(async () => {
      resolvePoll(page([item]));
      await Promise.resolve();
    });
    await flush();

    const recent = client.getQueryData<Page<NotificationResponse>>(
      notificationKeys.recent,
    );
    expect(recent?.content[0].isRead).toBe(true);
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(0);
  });

  it("fetches older pages when more than one poll page of notifications arrived", async () => {
    const existing = notification(1, {
      createdAt: "2026-12-20T08:00:00.000Z",
    });
    const fresh = Array.from({ length: 25 }, (_, index) =>
      notification(30 - index, {
        createdAt: new Date(
          Date.UTC(2026, 11, 20, 10, 30 - index),
        ).toISOString(),
      }),
    );
    const pages: Record<number, Page<NotificationResponse>> = {
      0: pageWithSize(fresh.slice(0, 20), {
        number: 0,
        size: 20,
        totalElements: 26,
        totalPages: 2,
      }),
      1: pageWithSize([...fresh.slice(20), existing], {
        number: 1,
        size: 20,
        totalElements: 26,
        totalPages: 2,
      }),
    };
    const client = makeClient({
      recent: page([existing]),
      list: page([existing]),
      unreadCount: 1,
    });
    mocks.getNotifications.mockResolvedValueOnce(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);
    mocks.getUnreadNotificationCount.mockResolvedValue(26);

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <div>Dashboard</div>
        </NotificationProvider>
      </QueryClientProvider>,
    );
    await flush();

    mocks.getNotifications.mockImplementation(
      (params: { page: number }) => Promise.resolve(pages[params.page]),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    await flush();

    const list = client.getQueryData<Page<NotificationResponse>>(
      notificationKeys.list,
    );
    expect(list?.content.map((item) => item.id)).toEqual([
      ...fresh.map((item) => item.id),
      existing.id,
    ]);
    expect(list?.totalElements).toBe(26);
    expect(mocks.toast).toHaveBeenCalledTimes(25);
    expect(mocks.toast).toHaveBeenCalledWith(
      "Notification 6",
      expect.objectContaining({ id: "notification-6" }),
    );
    expect(mocks.getNotifications).toHaveBeenLastCalledWith({
      page: 1,
      size: 20,
    });
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(26);
  });

  it("prepends missed notifications again when a stale list response replaced the cache", async () => {
    const existing = notification(1);
    const arrived = notification(10);
    const client = makeClient({
      recent: page([existing]),
      list: page([existing]),
      unreadCount: 1,
    });
    mocks.getNotifications.mockResolvedValueOnce(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <div>Dashboard</div>
        </NotificationProvider>
      </QueryClientProvider>,
    );
    await flush();

    mocks.getNotifications.mockResolvedValue(page([arrived, existing]));
    mocks.getUnreadNotificationCount.mockResolvedValue(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    await flush();
    expect(
      client
        .getQueryData<Page<NotificationResponse>>(notificationKeys.list)
        ?.content.map((item) => item.id),
    ).toEqual([10, 1]);

    // Simulate an older in-flight list response landing after the poll merge.
    client.setQueryData(notificationKeys.list, page([existing]));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    await flush();

    expect(
      client
        .getQueryData<Page<NotificationResponse>>(notificationKeys.list)
        ?.content.map((item) => item.id),
    ).toEqual([10, 1]);
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });

  it("increments the cached count once when the count endpoint fails", async () => {
    const existing = notification(1);
    const arrived = notification(10);
    const client = makeClient({
      recent: page([existing]),
      list: page([existing]),
      unreadCount: 1,
    });
    mocks.getNotifications.mockResolvedValueOnce(page([existing]));
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);

    render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <div>Dashboard</div>
        </NotificationProvider>
      </QueryClientProvider>,
    );
    await flush();

    mocks.getNotifications.mockResolvedValue(page([arrived, existing]));
    mocks.getUnreadNotificationCount.mockRejectedValueOnce(
      new Error("count unavailable"),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    await flush();

    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(2);
    expect(mocks.toast).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REALTIME_VISIBLE_INTERVAL_MS);
    });
    await flush();
    expect(client.getQueryData(notificationKeys.unreadCount)).toBe(2);
  });

  it("ignores an in-flight poll that resolves after unmount", async () => {
    const arrived = notification(10);
    const client = makeClient();
    let resolvePoll: (value: Page<NotificationResponse>) => void = () => {};
    mocks.getNotifications.mockImplementationOnce(
      () =>
        new Promise<Page<NotificationResponse>>((resolve) => {
          resolvePoll = resolve;
        }),
    );
    mocks.getUnreadNotificationCount.mockResolvedValueOnce(1);

    const { unmount } = render(
      <QueryClientProvider client={client}>
        <NotificationProvider>
          <div>Dashboard</div>
        </NotificationProvider>
      </QueryClientProvider>,
    );
    unmount();

    await act(async () => {
      resolvePoll(page([arrived]));
      await Promise.resolve();
    });
    await flush();

    expect(
      client.getQueryData<Page<NotificationResponse>>(notificationKeys.recent),
    ).toBeUndefined();
    expect(client.getQueryData(notificationKeys.unreadCount)).toBeUndefined();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});
