import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type { UserResponse } from "@/types/api";
import { Sidebar } from "./sidebar";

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

const EMPLOYEE_USER: UserResponse = {
  id: 1,
  fullName: "Employee One",
  email: "employee@company.com",
  status: "ACTIVE",
  departmentName: "Finance",
  roles: ["ROLE_EMPLOYEE"],
};

const MULTI_ROLE_USER: UserResponse = {
  id: 2,
  fullName: "Multi Role",
  email: "multi@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_ADMIN", "ROLE_AGENT"],
};

function setSession(user: UserResponse, activeRole: "ADMIN" | "AGENT" | "EMPLOYEE") {
  useAuthStore.setState({ user, activeRole, hydrated: true });
}

describe("Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pathname = "/employee/dashboard";
    mocks.search = "";
    document.cookie =
      "sd_active_role=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    setSession(EMPLOYEE_USER, "EMPLOYEE");
  });

  it("renders only the navigation items for the active role", () => {
    const { rerender } = render(<Sidebar role="EMPLOYEE" />);

    expect(
      screen.getByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("href", "/employee/dashboard");
    expect(
      screen.getByRole("link", { name: "Create Ticket" }),
    ).toHaveAttribute("href", "/employee/create-ticket");
    expect(screen.getByRole("button", { name: "My Requests" })).toBeInTheDocument();
    expect(screen.queryByText("User Management")).not.toBeInTheDocument();
    expect(screen.queryByText("Audit Logs")).not.toBeInTheDocument();
    expect(screen.queryByText("Agent List")).not.toBeInTheDocument();

    mocks.pathname = "/admin/dashboard";
    setSession(MULTI_ROLE_USER, "ADMIN");
    rerender(<Sidebar role="ADMIN" />);

    expect(
      screen.getByRole("button", { name: "User Management" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Audit Logs" })).toHaveAttribute(
      "href",
      "/admin/audit-logs",
    );
    expect(screen.queryByText("My Requests")).not.toBeInTheDocument();
    expect(screen.queryByText("Create Ticket")).not.toBeInTheDocument();
  });

  it("expands and collapses multi-item groups", async () => {
    const user = userEvent.setup();
    mocks.pathname = "/admin/dashboard";
    setSession(MULTI_ROLE_USER, "ADMIN");
    render(<Sidebar role="ADMIN" />);

    const group = screen.getByRole("button", { name: "User Management" });
    expect(group).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("link", { name: "All Users" }),
    ).not.toBeInTheDocument();

    await user.click(group);

    expect(group).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "All Users" })).toHaveAttribute(
      "href",
      "/admin/users",
    );
    expect(screen.getByRole("link", { name: "Create User" })).toHaveAttribute(
      "href",
      "/admin/users/new",
    );

    await user.click(group);
    expect(
      screen.queryByRole("link", { name: "All Users" }),
    ).not.toBeInTheDocument();
  });

  it("auto-opens the active group and marks the active item", () => {
    mocks.pathname = "/employee/my-requests";
    mocks.search = "status=OPEN";
    render(<Sidebar role="EMPLOYEE" />);

    const active = screen.getByRole("link", { name: "Open" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active).toHaveAttribute(
      "href",
      "/employee/my-requests?status=OPEN",
    );
    expect(
      screen.getByRole("link", { name: "All Requests" }),
    ).not.toHaveAttribute("aria-current");
    expect(
      screen.getByRole("link", { name: "Resolved" }),
    ).toBeInTheDocument();
  });

  it("calls onNavigate when a navigation link is clicked", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Sidebar role="EMPLOYEE" onNavigate={onNavigate} />);

    await user.click(screen.getByRole("link", { name: "Create Ticket" }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("collapses to an icon rail and exposes an expand control", async () => {
    const user = userEvent.setup();
    const onToggleCollapse = vi.fn();
    render(
      <Sidebar role="EMPLOYEE" collapsed onToggleCollapse={onToggleCollapse} />,
    );

    const toggle = screen.getByRole("button", { name: "Expand sidebar" });
    await user.click(toggle);
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
    expect(screen.queryByText("IT Service Desk")).not.toBeInTheDocument();
  });

  it("shows a collapse control when expanded", async () => {
    const user = userEvent.setup();
    const onToggleCollapse = vi.fn();
    render(<Sidebar role="EMPLOYEE" onToggleCollapse={onToggleCollapse} />);

    expect(screen.getByText("IT Service Desk")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Collapse sidebar" }),
    );
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);
  });

  it("switches role for multi-role users and navigates to that dashboard", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    mocks.pathname = "/admin/dashboard";
    setSession(MULTI_ROLE_USER, "ADMIN");
    render(<Sidebar role="ADMIN" onNavigate={onNavigate} />);

    const switcher = screen.getByRole("group", { name: "Switch active role" });
    expect(within(switcher).getByRole("button", { name: "ADMIN" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(within(switcher).getByRole("button", { name: "AGENT" }));

    expect(useAuthStore.getState().activeRole).toBe("AGENT");
    expect(mocks.push).toHaveBeenCalledWith("/agent/dashboard");
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("shows the role indicator and hides the switch control for single-role users", () => {
    render(<Sidebar role="EMPLOYEE" />);

    expect(screen.queryByRole("group", { name: "Switch active role" })).not.toBeInTheDocument();
    expect(screen.getByText("EMPLOYEE")).toBeInTheDocument();
    expect(screen.getByText("Employee One")).toBeInTheDocument();
  });

  it("logs out, clears the store and returns to login", async () => {
    const user = userEvent.setup();
    mocks.logout.mockResolvedValueOnce(undefined);
    render(<Sidebar role="EMPLOYEE" />);

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(mocks.logout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/login"));
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("still clears local state when the logout request fails", async () => {
    const user = userEvent.setup();
    mocks.logout.mockRejectedValueOnce(new Error("offline"));
    render(<Sidebar role="EMPLOYEE" />);

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/login"));
    expect(useAuthStore.getState().user).toBeNull();
  });
});
