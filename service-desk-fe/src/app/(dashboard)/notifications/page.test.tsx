import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import NotificationsPage from "./page";

vi.mock("@/lib/server/session", () => ({
  getSession: vi.fn().mockResolvedValue({ activeRole: "AGENT" }),
}));

vi.mock("@/features/notifications/components/notifications-view", () => ({
  NotificationsView: ({ role }: { role: string }) => (
    <div data-testid="notifications-view">Role: {role}</div>
  ),
}));

describe("NotificationsPage", () => {
  it("renders the shared notification center with the active role", async () => {
    render(await NotificationsPage());

    expect(screen.getByTestId("notifications-view")).toHaveTextContent(
      "Role: AGENT",
    );
  });
});
