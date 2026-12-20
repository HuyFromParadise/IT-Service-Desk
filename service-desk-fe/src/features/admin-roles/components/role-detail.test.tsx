import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserDetailResponse } from "@/types/api";
import { PERMISSION_GROUPS, roleHasPermission } from "../model";
import { RoleDetail } from "./role-detail";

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
    roles: ["ROLE_ADMIN"],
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
  {
    id: 4,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "INACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
];

function renderDetail(role: "ROLE_AGENT" | "ROLE_ADMIN" = "ROLE_AGENT") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <RoleDetail role={role} />
    </QueryClientProvider>,
  );
}

describe("RoleDetail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAdminUsers.mockResolvedValue(USERS);
  });

  it("renders every permission group as a read-only checked matrix", async () => {
    renderDetail("ROLE_AGENT");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Agent" }),
    ).toBeInTheDocument();
    expect(screen.getByText("ROLE_AGENT")).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/permission mapping/i);

    const matrix = screen.getByRole("group", { name: "Permission Groups" });
    for (const group of PERMISSION_GROUPS) {
      const checkbox = within(matrix).getByRole("checkbox", {
        name: group.label,
      });
      expect(checkbox).toBeDisabled();
      if (roleHasPermission("ROLE_AGENT", group.id)) {
        expect(checkbox).toBeChecked();
      } else {
        expect(checkbox).not.toBeChecked();
      }
    }
  });

  it("lists only users assigned to the role", async () => {
    renderDetail("ROLE_AGENT");

    const table = await screen.findByRole("table", { name: "assigned users" });
    expect(await within(table).findByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(table).getByText("Alan Turing")).toBeInTheDocument();
    expect(within(table).queryByText("Admin One")).not.toBeInTheDocument();
    expect(
      within(table).getByRole("link", { name: "Ada Lovelace" }),
    ).toHaveAttribute("href", "/admin/users/3");
  });

  it("keeps the static matrix visible when users fail to load", async () => {
    mocks.getAdminUsers.mockRejectedValueOnce(new Error("Users unavailable"));
    renderDetail("ROLE_ADMIN");

    expect(
      await screen.findByRole("heading", {
        name: "Could not load assigned users",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "Permission Groups" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
