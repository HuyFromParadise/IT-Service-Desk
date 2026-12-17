import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import { SessionProvider } from "./session-provider";

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
}));

vi.mock("../api", () => ({
  getMe: mocks.getMe,
}));

describe("SessionProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ user: null, activeRole: null, hydrated: false });
  });

  it("hydrates the user with the server-resolved active role", async () => {
    mocks.getMe.mockResolvedValue({
      id: 2,
      fullName: "Multi Role",
      email: "multi@company.com",
      status: "ACTIVE",
      departmentName: "IT",
      roles: ["ROLE_ADMIN", "ROLE_AGENT"],
    });

    render(
      <SessionProvider initialRole="AGENT">
        <span>Child</span>
      </SessionProvider>,
    );

    await waitFor(() =>
      expect(useAuthStore.getState().user?.email).toBe("multi@company.com"),
    );
    expect(useAuthStore.getState().activeRole).toBe("AGENT");
    expect(useAuthStore.getState().hydrated).toBe(true);
    expect(screen.getByText("Child")).toBeInTheDocument();
  });
});
