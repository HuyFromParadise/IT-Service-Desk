import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import { DashboardShell } from "./dashboard-shell";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  pathname: "/employee/dashboard",
  search: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    refresh: mocks.refresh,
  }),
  usePathname: () => mocks.pathname,
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

vi.mock("@/features/auth/api", () => ({
  logout: mocks.logout,
}));

vi.mock("@/features/notifications/components/notification-bell", () => ({
  NotificationBell: () => <button type="button">Notifications</button>,
}));

describe("DashboardShell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = "/employee/dashboard";
    mocks.search = "";
    document.cookie =
      "sd_active_role=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    useAuthStore.setState({
      user: {
        id: 1,
        fullName: "Employee One",
        email: "employee@company.com",
        status: "ACTIVE",
        departmentName: "Finance",
        roles: ["ROLE_EMPLOYEE"],
      },
      activeRole: "EMPLOYEE",
      hydrated: true,
    });
  });

  it("renders the skip link, sidebar, header and main content landmark", () => {
    render(
      <DashboardShell role="EMPLOYEE">
        <p>Dashboard content</p>
      </DashboardShell>,
    );

    const skipLink = screen.getByRole("link", { name: "Skip to main content" });
    expect(skipLink).toHaveAttribute("href", "#main-content");

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(within(main).getByText("Dashboard content")).toBeInTheDocument();

    expect(
      screen.getByRole("complementary", { name: "Sidebar navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("banner"),
    ).toBeInTheDocument();
  });

  it("collapses and expands the desktop sidebar rail", async () => {
    const user = userEvent.setup();
    render(
      <DashboardShell role="EMPLOYEE">
        <p>Content</p>
      </DashboardShell>,
    );

    const sidebar = screen.getByRole("complementary", {
      name: "Sidebar navigation",
    });
    expect(sidebar).toHaveAttribute("data-collapsed", "false");

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toBeInTheDocument();
  });

  it("opens the mobile drawer, closes on Escape and restores focus", async () => {
    const user = userEvent.setup();
    render(
      <DashboardShell role="EMPLOYEE">
        <p>Content</p>
      </DashboardShell>,
    );

    const toggle = screen.getByRole("button", { name: "Open navigation" });
    await user.click(toggle);

    const drawer = await screen.findByRole("dialog", { name: "Navigation" });
    expect(
      within(drawer).getByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("href", "/employee/dashboard");

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(toggle).toHaveFocus());
  });

  it("closes the mobile drawer after navigating from a link", async () => {
    const user = userEvent.setup();
    render(
      <DashboardShell role="EMPLOYEE">
        <p>Content</p>
      </DashboardShell>,
    );

    await user.click(screen.getByRole("button", { name: "Open navigation" }));
    const drawer = await screen.findByRole("dialog", { name: "Navigation" });

    await user.click(
      within(drawer).getByRole("link", { name: "Create Ticket" }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Navigation" }),
      ).not.toBeInTheDocument(),
    );
  });
});
