import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserDetailResponse } from "@/types/api";
import { RoleList } from "./role-list";

const mocks = vi.hoisted(() => ({
  getAdminUsers: vi.fn(),
}));

vi.mock("@/features/admin-users/api", () => ({
  getAdminUsers: mocks.getAdminUsers,
}));

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Admin One",
    email: "admin@company.com",
    status: "ACTIVE",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_ADMIN", "ROLE_EMPLOYEE"],
  },
  {
    id: 2,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 3,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT", "ROLE_EMPLOYEE"],
  },
];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <RoleList />
    </QueryClientProvider>,
  );
}

describe("RoleList", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAdminUsers.mockResolvedValue(USERS);
  });

  it("renders static role rows with assigned user counts", async () => {
    renderList();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Roles" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/static reference/i);

    const summary = screen.getByRole("region", { name: "Role summary" });
    expect(within(summary).getByText("Total Roles")).toBeInTheDocument();
    expect(within(summary).getByText("Permission Groups")).toBeInTheDocument();

    const table = await screen.findByRole("table", { name: "roles" });
    const agentRow = (await within(table).findByText("Agent")).closest("tr");
    expect(agentRow).not.toBeNull();
    expect(within(agentRow as HTMLElement).getByText("1")).toBeInTheDocument();
    expect(
      within(agentRow as HTMLElement).getByText("Not tracked"),
    ).toBeInTheDocument();
    expect(
      within(agentRow as HTMLElement).getByRole("link", { name: "View" }),
    ).toHaveAttribute("href", "/admin/roles/ROLE_AGENT");
    expect(
      within(agentRow as HTMLElement).getByRole("link", {
        name: "View users",
      }),
    ).toHaveAttribute("href", "/admin/roles/ROLE_AGENT#assigned-users");
  });

  it("shows an error with retry when users cannot be loaded", async () => {
    mocks.getAdminUsers.mockRejectedValueOnce(new Error("Users unavailable"));
    renderList();

    expect(
      await screen.findByRole("heading", { name: "Could not load roles" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
