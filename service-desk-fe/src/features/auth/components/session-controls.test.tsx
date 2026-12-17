import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type { UserResponse } from "@/types/api";
import { SessionControls } from "./session-controls";

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    refresh: mocks.refresh,
  }),
}));

vi.mock("../api", () => ({
  logout: mocks.logout,
}));

const MULTI_ROLE_USER: UserResponse = {
  id: 2,
  fullName: "Multi Role",
  email: "multi@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_ADMIN", "ROLE_AGENT"],
};

describe("SessionControls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.cookie =
      "sd_active_role=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    useAuthStore.setState({
      user: MULTI_ROLE_USER,
      activeRole: "ADMIN",
      hydrated: true,
    });
  });

  it("shows the signed-in user and offers only roles they hold", () => {
    render(<SessionControls />);

    expect(screen.getByText("Multi Role")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ADMIN" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "AGENT" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "MANAGER" })).toBeNull();
    expect(screen.queryByRole("button", { name: "EMPLOYEE" })).toBeNull();
  });

  it("switches role and navigates to that role's dashboard", async () => {
    const user = userEvent.setup();
    render(<SessionControls />);

    await user.click(screen.getByRole("button", { name: "AGENT" }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/agent/dashboard"));
    expect(useAuthStore.getState().activeRole).toBe("AGENT");
  });

  it("logs out, clears the store and returns to login", async () => {
    const user = userEvent.setup();
    mocks.logout.mockResolvedValueOnce(undefined);
    render(<SessionControls />);

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(mocks.logout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/login"));
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("still clears local state when the logout request fails", async () => {
    const user = userEvent.setup();
    mocks.logout.mockRejectedValueOnce(new Error("offline"));
    render(<SessionControls />);

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/login"));
    expect(useAuthStore.getState().user).toBeNull();
  });
});
