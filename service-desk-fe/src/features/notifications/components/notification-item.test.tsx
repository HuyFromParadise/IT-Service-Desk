import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NotificationResponse } from "@/types/api";
import { NotificationItem } from "./notification-item";

const UNREAD: NotificationResponse = {
  id: 1,
  userId: 7,
  ticketId: 11,
  ticketNumber: "SD-1011",
  title: "Agent replied to your ticket",
  message: "Please try the wired connection and share the result.",
  type: "COMMENT_ADDED",
  isRead: false,
  createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
};

describe("NotificationItem", () => {
  it("renders title, message, type, ticket, timestamp and unread status", () => {
    render(
      <NotificationItem
        notification={UNREAD}
        role="EMPLOYEE"
        onMarkRead={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Agent replied to your ticket"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Please try the wired connection and share the result."),
    ).toBeInTheDocument();
    expect(screen.getByText("New reply")).toBeInTheDocument();
    expect(screen.getByText("SD-1011")).toBeInTheDocument();
    expect(screen.getByText("2h ago")).toBeInTheDocument();
    expect(screen.getByText("Unread")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open ticket SD-1011" }),
    ).toHaveAttribute("href", "/employee/my-requests?ticket=11");
    expect(
      screen.getByRole("button", {
        name: 'Mark "Agent replied to your ticket" as read',
      }),
    ).toBeInTheDocument();
  });

  it("marks an unread notification through the shared action", async () => {
    const user = userEvent.setup();
    const onMarkRead = vi.fn();
    render(
      <NotificationItem
        notification={UNREAD}
        role="AGENT"
        onMarkRead={onMarkRead}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: 'Mark "Agent replied to your ticket" as read',
      }),
    );

    expect(onMarkRead).toHaveBeenCalledWith(UNREAD);
    expect(
      screen.getByRole("link", { name: "Open ticket SD-1011" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=11");
  });

  it("renders a read notification without a mark-read action", () => {
    render(
      <NotificationItem
        notification={{ ...UNREAD, isRead: true }}
        role="EMPLOYEE"
      />,
    );

    expect(screen.getByText("Read")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Mark .* as read/ }),
    ).not.toBeInTheDocument();
  });

  it("omits the ticket link for non-ticket notifications", () => {
    render(
      <NotificationItem
        notification={{ ...UNREAD, ticketId: null, ticketNumber: null }}
        role="EMPLOYEE"
      />,
    );

    expect(screen.queryByRole("link", { name: /Open ticket/ })).toBeNull();
  });

  it("shows an accessible unread dot in compact bell items", () => {
    render(
      <NotificationItem notification={UNREAD} role="EMPLOYEE" compact />,
    );

    expect(
      screen.getByRole("img", { name: "Unread notification" }),
    ).toBeInTheDocument();
  });
});
