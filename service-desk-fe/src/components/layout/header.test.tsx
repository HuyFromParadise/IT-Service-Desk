import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type { UserResponse } from "@/types/api";
import { Header } from "./header";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  logout: vi.fn(),
  pathname: "/admin/users",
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
  NotificationBell: ({
    fallbackUnreadCount = 0,
  }: {
    fallbackUnreadCount?: number;
  }) => (
    <button
      type="button"
      aria-label={
        fallbackUnreadCount > 0
          ? `Notifications, ${fallbackUnreadCount} unread`
          : "Notifications"
      }
    >
      {fallbackUnreadCount > 0 ? fallbackUnreadCount : null}
    </button>
  ),
}));

const ADMIN_USER: UserResponse = {
  id: 1,
  fullName: "Admin One",
  email: "admin@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_ADMIN"],
};

const EMPLOYEE_USER: UserResponse = {
  id: 2,
  fullName: "Employee One",
  email: "employee@company.com",
  status: "ACTIVE",
  departmentName: "Finance",
  roles: ["ROLE_EMPLOYEE"],
};

describe("Header", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = "/admin/users";
    mocks.search = "";
    document.cookie =
      "sd_active_role=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    useAuthStore.setState({
      user: ADMIN_USER,
      activeRole: "ADMIN",
      hydrated: true,
    });
  });

  it("renders role-aware breadcrumbs from the current route", () => {
    render(<Header role="ADMIN" />);

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(nav).toHaveTextContent("Dashboard");
    expect(nav).toHaveTextContent("User Management");
    expect(nav).toHaveTextContent("All Users");
  });

  it("shows the user name and active role", () => {
    render(<Header role="ADMIN" />);

    expect(screen.getByText("Admin One")).toBeInTheDocument();
    expect(screen.getByText("ADMIN")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Account menu for Admin One" }),
    ).toBeInTheDocument();
  });

  it("shows global search only for admins and managers", () => {
    const { rerender } = render(<Header role="ADMIN" />);
    expect(
      screen.getByRole("searchbox", { name: "Global search" }),
    ).toBeInTheDocument();

    rerender(<Header role="MANAGER" />);
    expect(
      screen.getByRole("searchbox", { name: "Global search" }),
    ).toBeInTheDocument();

    rerender(<Header role="AGENT" />);
    expect(
      screen.queryByRole("searchbox", { name: "Global search" }),
    ).not.toBeInTheDocument();

    rerender(<Header role="EMPLOYEE" />);
    expect(
      screen.queryByRole("searchbox", { name: "Global search" }),
    ).not.toBeInTheDocument();
  });

  it("shows the notification dropdown with an unread count", () => {
    render(<Header role="ADMIN" unreadCount={3} />);

    const bell = screen.getByRole("button", {
      name: "Notifications, 3 unread",
    });
    expect(bell).toHaveTextContent("3");

    render(<Header role="ADMIN" unreadCount={0} />);
    expect(
      screen.getAllByRole("button", { name: "Notifications" })[0],
    ).toBeInTheDocument();
  });

  it("opens the user menu with the spec options and role-aware profile link", async () => {
    const user = userEvent.setup();
    render(<Header role="ADMIN" />);

    await user.click(screen.getByRole("button", { name: /Admin One/i }));

    expect(
      await screen.findByRole("menuitem", { name: "My Profile" }),
    ).toHaveAttribute("href", "/admin/profile");
    expect(
      screen.getByRole("menuitem", { name: "Account Settings" }),
    ).toHaveAttribute("href", "/account/settings");
    expect(
      screen.getByRole("menuitem", { name: "Change Password" }),
    ).toHaveAttribute("href", "/account/change-password");
    expect(
      screen.getByRole("menuitem", { name: "Logout" }),
    ).toBeInTheDocument();
  });

  it("uses the employee profile route for employees", async () => {
    const user = userEvent.setup();
    mocks.pathname = "/employee/dashboard";
    useAuthStore.setState({
      user: EMPLOYEE_USER,
      activeRole: "EMPLOYEE",
      hydrated: true,
    });
    render(<Header role="EMPLOYEE" />);

    await user.click(screen.getByRole("button", { name: /Employee One/i }));
    expect(
      await screen.findByRole("menuitem", { name: "My Profile" }),
    ).toHaveAttribute("href", "/employee/profile");
  });

  it("logs out from the user menu", async () => {
    const user = userEvent.setup();
    mocks.logout.mockResolvedValueOnce(undefined);
    render(<Header role="ADMIN" />);

    await user.click(screen.getByRole("button", { name: /Admin One/i }));
    await user.click(await screen.findByRole("menuitem", { name: "Logout" }));

    await waitFor(() => expect(mocks.logout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/login"));
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("calls onOpenSidebar from the mobile navigation toggle", async () => {
    const user = userEvent.setup();
    const onOpenSidebar = vi.fn();
    render(<Header role="ADMIN" onOpenSidebar={onOpenSidebar} />);

    await user.click(
      screen.getByRole("button", { name: "Open navigation" }),
    );
    expect(onOpenSidebar).toHaveBeenCalledTimes(1);
  });
});
