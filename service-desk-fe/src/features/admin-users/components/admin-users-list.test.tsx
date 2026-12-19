import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuditLogResponse,
  DepartmentResponse,
  UserDetailResponse,
} from "@/types/api";
import { LAST_ADMIN_MESSAGE } from "../model";
import { AdminUsersList } from "./admin-users-list";

const mocks = vi.hoisted(() => ({
  getAdminUsers: vi.fn(),
  getAllAuditLogs: vi.fn(),
  getDepartments: vi.fn(),
  updateAdminUserStatus: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getAdminUsers: mocks.getAdminUsers,
  getAllAuditLogs: mocks.getAllAuditLogs,
  getDepartments: mocks.getDepartments,
  updateAdminUserStatus: mocks.updateAdminUserStatus,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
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
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT", "ROLE_EMPLOYEE"],
  },
  {
    id: 3,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "INACTIVE",
    departmentId: 8,
    departmentName: "Finance",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 4,
    fullName: "Locked User",
    email: "locked@company.com",
    status: "LOCKED",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_EMPLOYEE"],
  },
];

const LOGS: AuditLogResponse[] = [
  {
    id: 1,
    userId: 2,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: 2,
    oldValue: null,
    newValue: null,
    ipAddress: "127.0.0.1",
    createdAt: "2026-12-19T09:00:00.000Z",
  },
];

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 7,
    name: "IT Operations",
    description: "Ops",
    userCount: 1,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 8,
    name: "Finance",
    description: "Finance team",
    userCount: 1,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminUsersList />
    </QueryClientProvider>,
  );
}

function usersTable() {
  return screen.getByRole("table", { name: "users" });
}

function rowFor(name: string) {
  return within(usersTable()).getByText(name).closest("tr") as HTMLElement;
}

describe("AdminUsersList", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAdminUsers.mockResolvedValue(USERS);
    mocks.getAllAuditLogs.mockResolvedValue(LOGS);
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.updateAdminUserStatus.mockResolvedValue({
      ...USERS[1],
      status: "INACTIVE",
    });
  });

  it("renders summary cards, filters, search and the users table", async () => {
    renderList();

    expect(
      await screen.findByRole("heading", { level: 1, name: "All Users" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create User" }),
    ).toHaveAttribute("href", "/admin/users/new");

    const summary = await screen.findByRole("region", {
      name: "User summary",
    });
    expect(within(summary).getByText("Total Users")).toBeInTheDocument();
    expect(within(summary).getByText("4")).toBeInTheDocument();
    expect(within(summary).getByText("Active Users")).toBeInTheDocument();
    expect(within(summary).getByText("Inactive Users")).toBeInTheDocument();
    expect(within(summary).getByText("Locked Accounts")).toBeInTheDocument();

    expect(screen.getByRole("searchbox", { name: "Search users" })).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getByLabelText("Created from")).toBeInTheDocument();
    expect(screen.getByLabelText("Created to")).toBeInTheDocument();

    const table = await screen.findByRole("table", { name: "users" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "User",
      "Email",
      "Roles",
      "Department",
      "Status",
      "Last Login",
      "Actions",
    ]);

    const ada = rowFor("Ada Lovelace");
    expect(within(ada).getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute(
      "href",
      "/admin/users/2",
    );
    expect(within(ada).getByText("Agent")).toBeInTheDocument();
    expect(within(ada).getByText("Employee")).toBeInTheDocument();
    expect(within(ada).getByText("IT Operations")).toBeInTheDocument();
    expect(within(ada).getByText("Active")).toBeInTheDocument();

    const grace = rowFor("Grace Hopper");
    expect(within(grace).getByText("Inactive")).toBeInTheDocument();
    expect(within(grace).getByRole("button", { name: "Activate Grace Hopper" })).toBeInTheDocument();

    const locked = rowFor("Locked User");
    expect(within(locked).getByText("Locked")).toBeInTheDocument();
    expect(within(locked).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("filters by search and role and clears filters", async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole("table", { name: "users" });

    const searchBox = screen.getByRole("searchbox", { name: "Search users" });
    await user.type(searchBox, "grace");
    expect(searchBox).toHaveValue("grace");
    await waitFor(
      () => {
        expect(within(usersTable()).getAllByRole("row")).toHaveLength(2);
      },
      { timeout: 1500 },
    );
    expect(within(usersTable()).getByText("Grace Hopper")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(
      () => expect(within(usersTable()).getAllByRole("row")).toHaveLength(5),
      { timeout: 1500 },
    );

    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "ROLE_AGENT" },
    });
    expect(within(usersTable()).getAllByRole("row")).toHaveLength(2);
    expect(within(usersTable()).getByText("Ada Lovelace")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(within(usersTable()).getAllByRole("row")).toHaveLength(5);
  });

  it("requires confirmation before deactivating a user", async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole("table", { name: "users" });

    await user.click(
      within(rowFor("Ada Lovelace")).getByRole("button", { name: "Deactivate Ada Lovelace" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Deactivate user?",
    });
    expect(within(dialog).getByText(/Ada Lovelace/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(mocks.updateAdminUserStatus).not.toHaveBeenCalled();

    await user.click(
      within(rowFor("Ada Lovelace")).getByRole("button", { name: "Deactivate Ada Lovelace" }),
    );
    const confirmDialog = await screen.findByRole("dialog", {
      name: "Deactivate user?",
    });
    await user.click(
      within(confirmDialog).getByRole("button", { name: "Deactivate" }),
    );

    await waitFor(() =>
      expect(mocks.updateAdminUserStatus).toHaveBeenCalledWith(2, "INACTIVE"),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("User deactivated");
  });

  it("blocks deactivating the last active administrator with a message", async () => {
    const user = userEvent.setup();
    renderList();
    await screen.findByRole("table", { name: "users" });

    await user.click(
      within(rowFor("Admin One")).getByRole("button", { name: "Deactivate Admin One" }),
    );

    expect(mocks.toastError).toHaveBeenCalledWith(LAST_ADMIN_MESSAGE);
    expect(mocks.updateAdminUserStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("updates cached users so a second admin deactivation is blocked before refetch completes", async () => {
    const user = userEvent.setup();
    const admins: UserDetailResponse[] = [
      USERS[0],
      {
        id: 5,
        fullName: "Admin Two",
        email: "admin2@company.com",
        status: "ACTIVE",
        departmentId: null,
        departmentName: null,
        roles: ["ROLE_ADMIN"],
      },
    ];
    mocks.getAdminUsers.mockReset();
    mocks.getAdminUsers.mockResolvedValueOnce(admins);
    mocks.getAdminUsers.mockImplementation(() => new Promise(() => {}));
    mocks.updateAdminUserStatus.mockResolvedValueOnce({
      ...admins[0],
      status: "INACTIVE",
    });
    renderList();
    await screen.findByRole("table", { name: "users" });

    await user.click(
      within(rowFor("Admin One")).getByRole("button", { name: "Deactivate Admin One" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Deactivate user?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith("User deactivated"),
    );

    await user.click(
      within(rowFor("Admin Two")).getByRole("button", { name: "Deactivate Admin Two" }),
    );

    expect(mocks.toastError).toHaveBeenCalledWith(LAST_ADMIN_MESSAGE);
    expect(mocks.updateAdminUserStatus).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("invalidates related user, audit and dashboard caches after status changes", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    render(
      <QueryClientProvider client={client}>
        <AdminUsersList />
      </QueryClientProvider>,
    );
    await screen.findByRole("table", { name: "users" });

    await user.click(
      within(rowFor("Ada Lovelace")).getByRole("button", { name: "Deactivate Ada Lovelace" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Deactivate user?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    await waitFor(() => {
      const keys = invalidateSpy.mock.calls.map(([options]) => options?.queryKey);
      expect(keys).toContainEqual(["admin-users"]);
      expect(keys).toContainEqual(["admin-user"]);
      expect(keys).toContainEqual(["audit-logs"]);
      expect(keys).toContainEqual(["users", "admin"]);
      expect(keys).toContainEqual(["dashboard", "admin"]);
    });
  });

  it("keeps users available when departments fail to load", async () => {
    mocks.getDepartments.mockRejectedValueOnce(new Error("Departments down"));
    renderList();

    expect(
      await screen.findByRole("table", { name: "users" }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load departments",
    );
  });

  it("shows loading, error and retry states", async () => {
    mocks.getAdminUsers.mockRejectedValueOnce(new Error("Users unavailable"));
    const user = userEvent.setup();
    renderList();

    expect(screen.getByRole("status", { name: "Loading users" })).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Could not load users" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Users unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("table", { name: "users" }),
    ).toBeInTheDocument();
  });

  it("shows an empty state when no users match filters", async () => {
    renderList();
    await screen.findByRole("table", { name: "users" });

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "LOCKED" },
    });
    fireEvent.change(screen.getByLabelText("Department"), {
      target: { value: "7" },
    });

    expect(
      await screen.findByText("No users match your filters"),
    ).toBeInTheDocument();
  });
});
