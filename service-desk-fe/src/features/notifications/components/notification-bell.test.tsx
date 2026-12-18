import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationResponse, Page } from "@/types/api";
import { NotificationBell } from "./notification-bell";

const mocks = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  markRead: vi.fn(),
  markAllRead: vi.fn(),
}));

vi.mock("../api", () => ({
  getNotifications: mocks.getNotifications,
  getUnreadNotificationCount: mocks.getUnreadNotificationCount,
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));

vi.mock("../use-notification-actions", () => ({
  notificationKeys: {
    list: ["notifications", "list"],
    recent: ["notifications", "recent"],
    unreadCount: ["notifications", "unread-count"],
  },
  useNotificationActions: () => ({
    markReadMutation: {
      mutate: mocks.markRead,
      isPending: false,
      variables: undefined,
    },
    markAllReadMutation: {
      mutate: mocks.markAllRead,
      isPending: false,
    },
  }),
}));

function item(id: number, isRead = false): NotificationResponse {
  return {
    id,
    userId: 7,
    ticketId: 10 + id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Notification ${id}`,
    message: `Message ${id}`,
    type: id % 2 === 0 ? "TICKET_ASSIGNED" : "COMMENT_ADDED",
    isRead,
    createdAt: new Date(Date.now() - id * 60_000).toISOString(),
  };
}

function page(items: NotificationResponse[]): Page<NotificationResponse> {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: 5,
    first: true,
    last: true,
    numberOfElements: items.length,
    empty: items.length === 0,
  };
}

function renderBell() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NotificationBell role="EMPLOYEE" />
    </QueryClientProvider>,
  );
}

describe("NotificationBell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getNotifications.mockResolvedValue(
      page([item(1), item(2, true), item(3), item(4), item(5), item(6)]),
    );
    mocks.getUnreadNotificationCount.mockResolvedValue(7);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the unread count and latest five notifications in a dropdown", async () => {
    const user = userEvent.setup();
    renderBell();

    const trigger = await screen.findByRole("button", {
      name: "Notifications, 7 unread",
    });
    expect(trigger).toHaveTextContent("7");
    expect(mocks.getNotifications).toHaveBeenCalledWith({ page: 0, size: 5 });

    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", {
      name: "Notifications",
    });

    for (const id of [1, 2, 3, 4, 5]) {
      expect(within(dialog).getByText(`Notification ${id}`)).toBeInTheDocument();
    }
    expect(within(dialog).queryByText("Notification 6")).not.toBeInTheDocument();
    expect(
      within(dialog).getAllByRole("img", { name: "Unread notification" }),
    ).toHaveLength(4);
    expect(
      within(dialog).getByRole("link", { name: "View all notifications" }),
    ).toHaveAttribute("href", "/notifications");
    expect(
      within(dialog).getByRole("link", { name: "Open ticket SD-1001" }),
    ).toHaveAttribute("href", "/employee/my-requests?ticket=11");
  });

  it("uses the shared mark-read action from the dropdown", async () => {
    const user = userEvent.setup();
    renderBell();

    await user.click(
      await screen.findByRole("button", { name: "Notifications, 7 unread" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Notifications",
    });
    await user.click(
      within(dialog).getByRole("button", {
        name: 'Mark "Notification 1" as read',
      }),
    );

    expect(mocks.markRead).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1 }),
    );
  });

  it("shows an empty dropdown when there are no notifications", async () => {
    const user = userEvent.setup();
    mocks.getNotifications.mockResolvedValue(page([]));
    mocks.getUnreadNotificationCount.mockResolvedValue(0);
    renderBell();

    await user.click(
      await screen.findByRole("button", { name: "Notifications" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Notifications",
    });
    expect(within(dialog).getByText("No notifications yet")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: "View all notifications" }),
    ).toBeInTheDocument();
  });

  it("polls the unread count every 30 seconds", async () => {
    vi.useFakeTimers();
    renderBell();

    await act(async () => {
      await Promise.resolve();
    });
    expect(mocks.getUnreadNotificationCount).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(29_999);
    });
    expect(mocks.getUnreadNotificationCount).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(mocks.getUnreadNotificationCount).toHaveBeenCalledTimes(2);
  });
});
