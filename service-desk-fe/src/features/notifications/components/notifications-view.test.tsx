import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationResponse, Page } from "@/types/api";
import { NotificationsView } from "./notifications-view";

const mocks = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getNotifications: mocks.getNotifications,
  getUnreadNotificationCount: mocks.getUnreadNotificationCount,
  markNotificationRead: mocks.markNotificationRead,
  markAllNotificationsRead: mocks.markAllNotificationsRead,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const ITEMS: NotificationResponse[] = [
  {
    id: 1,
    userId: 7,
    ticketId: 11,
    ticketNumber: "SD-1011",
    title: "Agent replied to your ticket",
    message: "Please try the wired connection and share the result.",
    type: "COMMENT_ADDED",
    isRead: false,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 2,
    userId: 7,
    ticketId: 12,
    ticketNumber: "SD-1012",
    title: "Your ticket has been assigned",
    message: "Grace Hopper is now working on your request.",
    type: "TICKET_ASSIGNED",
    isRead: true,
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 3,
    userId: 7,
    ticketId: 13,
    ticketNumber: "SD-1013",
    title: "Ticket SLA is approaching",
    message: "Your ticket needs attention soon.",
    type: "SLA_WARNING",
    isRead: false,
    createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
  },
];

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

function renderView(role: "EMPLOYEE" | "AGENT" = "EMPLOYEE") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NotificationsView role={role} />
    </QueryClientProvider>,
  );
}

async function waitForList() {
  return screen.findByRole("list", { name: "Notifications" });
}

describe("NotificationsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getNotifications.mockResolvedValue(page(ITEMS));
    mocks.getUnreadNotificationCount.mockResolvedValue(2);
  });

  it("shows a loading state", () => {
    mocks.getNotifications.mockReturnValue(new Promise(() => {}));
    renderView();

    expect(
      screen.getByRole("status", { name: "Loading notifications" }),
    ).toBeInTheDocument();
  });

  it("renders notifications, unread count and role-aware ticket links", async () => {
    renderView("AGENT");
    const list = await waitForList();

    expect(
      screen.getByRole("heading", { level: 1, name: "Notifications" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 unread")).toBeInTheDocument();
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("New reply")).toBeInTheDocument();
    expect(screen.getByText("Ticket assigned")).toBeInTheDocument();
    expect(screen.getByText("SLA warning")).toBeInTheDocument();
    expect(screen.getByText("2h ago")).toBeInTheDocument();
    expect(screen.getByText("SD-1011")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open ticket SD-1011" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=11");
    expect(within(list).getAllByText("Unread")).toHaveLength(2);
    expect(screen.getByText("Read")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark all as read" }),
    ).toBeEnabled();
  });

  it("filters the list with All and Unread tabs", async () => {
    const user = userEvent.setup();
    renderView();
    const list = await waitForList();

    await user.click(screen.getByRole("tab", { name: "Unread" }));

    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(
      within(list).queryByText("Your ticket has been assigned"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Unread" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.click(screen.getByRole("tab", { name: "All" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
  });

  it("marks one notification read optimistically and derives the unread count", async () => {
    const user = userEvent.setup();
    let resolveRead!: (value: NotificationResponse) => void;
    mocks.markNotificationRead.mockReturnValueOnce(
      new Promise<NotificationResponse>((resolve) => {
        resolveRead = resolve;
      }),
    );
    renderView();
    await waitForList();

    await user.click(
      screen.getByRole("button", {
        name: 'Mark "Agent replied to your ticket" as read',
      }),
    );

    expect(await screen.findByText("1 unread")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: 'Mark "Agent replied to your ticket" as read',
      }),
    ).not.toBeInTheDocument();
    expect(mocks.markNotificationRead).toHaveBeenCalledWith(1);

    await act(async () => {
      resolveRead({ ...ITEMS[0], isRead: true });
    });
    expect(screen.getByText("1 unread")).toBeInTheDocument();
  });

  it("rolls back a failed mark-read mutation and restores the unread count", async () => {
    const user = userEvent.setup();
    let rejectRead!: (error: Error) => void;
    mocks.markNotificationRead.mockReturnValueOnce(
      new Promise<NotificationResponse>((_resolve, reject) => {
        rejectRead = reject;
      }),
    );
    renderView();
    await waitForList();

    await user.click(
      screen.getByRole("button", {
        name: 'Mark "Agent replied to your ticket" as read',
      }),
    );
    expect(await screen.findByText("1 unread")).toBeInTheDocument();

    await act(async () => {
      rejectRead(new Error("Could not update notification"));
    });

    expect(await screen.findByText("2 unread")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: 'Mark "Agent replied to your ticket" as read',
      }),
    ).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Could not update notification",
    );
  });

  it("marks all notifications read optimistically", async () => {
    const user = userEvent.setup();
    let resolveAll!: () => void;
    mocks.markAllNotificationsRead.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        resolveAll = resolve;
      }),
    );
    renderView();
    await waitForList();

    await user.click(screen.getByRole("button", { name: "Mark all as read" }));

    expect(await screen.findByText("0 unread")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Notifications" });
    expect(within(list).queryByText("Unread")).not.toBeInTheDocument();
    expect(
      within(list).queryByRole("button", { name: /^Mark "/ }),
    ).not.toBeInTheDocument();
    expect(mocks.markAllNotificationsRead).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveAll();
    });
    expect(screen.getByText("0 unread")).toBeInTheDocument();
  });

  it("rolls back a failed mark-all-read mutation", async () => {
    const user = userEvent.setup();
    let rejectAll!: (error: Error) => void;
    mocks.markAllNotificationsRead.mockReturnValueOnce(
      new Promise<void>((_resolve, reject) => {
        rejectAll = reject;
      }),
    );
    renderView();
    await waitForList();

    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(await screen.findByText("0 unread")).toBeInTheDocument();

    await act(async () => {
      rejectAll(new Error("Bulk update failed"));
    });

    expect(await screen.findByText("2 unread")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Notifications" });
    expect(within(list).getAllByText("Unread")).toHaveLength(2);
    expect(mocks.toastError).toHaveBeenCalledWith("Bulk update failed");
  });

  it("shows empty states for all and unread tabs", async () => {
    const user = userEvent.setup();
    mocks.getNotifications.mockResolvedValue(page([]));
    mocks.getUnreadNotificationCount.mockResolvedValue(0);
    renderView();

    expect(await screen.findByText("No notifications yet")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();

    await user.click(screen.getByRole("tab", { name: "Unread" }));
    expect(screen.getByText("No unread notifications")).toBeInTheDocument();
  });

  it("shows an error and retries loading", async () => {
    const user = userEvent.setup();
    mocks.getNotifications
      .mockRejectedValueOnce(new Error("Notifications unavailable"))
      .mockResolvedValue(page(ITEMS));
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load notifications");
    expect(alert).toHaveTextContent("Notifications unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitForList();
    expect(mocks.getNotifications).toHaveBeenCalledTimes(2);
  });
});
