import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type { UserResponse } from "@/types/api";
import { readAccountPreferences } from "../local-preferences";
import { AccountSettings } from "./account-settings";

const mocks = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const USER: UserResponse = {
  id: 21,
  fullName: "Lin Chen",
  email: "lin@company.com",
  status: "ACTIVE",
  departmentName: "Operations",
  roles: ["ROLE_EMPLOYEE"],
};

function setSession(user: UserResponse | null) {
  useAuthStore.setState({ user, activeRole: user ? "EMPLOYEE" : null, hydrated: true });
}

describe("AccountSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    setSession(USER);
  });

  it("shows notification preference switches defaulting to on", () => {
    render(<AccountSettings />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Account Settings" }),
    ).toBeInTheDocument();

    const prefs = screen.getByRole("region", {
      name: "Notification Preferences",
    });
    for (const label of [
      "Email notifications",
      "In-app notifications",
      "Ticket updates",
      "SLA alerts",
    ]) {
      const toggle = within(prefs).getByRole("switch", { name: label });
      expect(toggle).toHaveAttribute("aria-checked", "true");
    }
  });

  it("persists toggled preferences per user and confirms the save", async () => {
    const user = userEvent.setup();
    render(<AccountSettings />);

    const prefs = screen.getByRole("region", {
      name: "Notification Preferences",
    });
    const email = within(prefs).getByRole("switch", {
      name: "Email notifications",
    });
    await user.click(email);

    expect(email).toHaveAttribute("aria-checked", "false");
    expect(readAccountPreferences(USER.id)).toEqual({
      emailNotifications: false,
      inAppNotifications: true,
      ticketUpdates: true,
      slaAlerts: true,
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Notification preferences saved",
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Notification preferences saved",
    );

    await user.click(
      within(prefs).getByRole("switch", { name: "SLA alerts" }),
    );
    expect(readAccountPreferences(USER.id)).toMatchObject({
      emailNotifications: false,
      slaAlerts: false,
    });
  });

  it("restores previously saved preferences for the signed-in user", () => {
    window.localStorage.setItem(
      `sd:account:${USER.id}:preferences`,
      JSON.stringify({
        emailNotifications: false,
        inAppNotifications: true,
        ticketUpdates: false,
        slaAlerts: true,
      }),
    );
    render(<AccountSettings />);

    const prefs = screen.getByRole("region", {
      name: "Notification Preferences",
    });
    expect(
      within(prefs).getByRole("switch", { name: "Email notifications" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      within(prefs).getByRole("switch", { name: "Ticket updates" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(
      within(prefs).getByRole("switch", { name: "In-app notifications" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("displays the device timezone and current local time", () => {
    render(<AccountSettings />);

    const timezone = screen.getByRole("region", { name: "Timezone" });
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(within(timezone).getByText(zone)).toBeInTheDocument();
    expect(within(timezone).getByText(/Current local time/i)).toBeInTheDocument();
    expect(
      within(timezone).getByText(/follows this device/i),
    ).toBeInTheDocument();
  });

  it("shows an error state when no user is signed in", () => {
    setSession(null);
    render(<AccountSettings />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Account settings unavailable",
    );
  });
});
