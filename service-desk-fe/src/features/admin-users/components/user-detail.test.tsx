import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AuditLogResponse,
  DepartmentResponse,
  UserDetailResponse,
} from "@/types/api";
import { LAST_ADMIN_MESSAGE } from "../model";
import { UserDetail } from "./user-detail";

const mocks = vi.hoisted(() => ({
  getAdminUser: vi.fn(),
  getAdminUsers: vi.fn(),
  getDepartments: vi.fn(),
  getRecentUserLogs: vi.fn(),
  getAllAuditLogs: vi.fn(),
  updateAdminUser: vi.fn(),
  updateAdminUserRoles: vi.fn(),
  updateAdminUserStatus: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getAdminUser: mocks.getAdminUser,
  getAdminUsers: mocks.getAdminUsers,
  getDepartments: mocks.getDepartments,
  getRecentUserLogs: mocks.getRecentUserLogs,
  getAllAuditLogs: mocks.getAllAuditLogs,
  updateAdminUser: mocks.updateAdminUser,
  updateAdminUserRoles: mocks.updateAdminUserRoles,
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
    userCount: 0,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
];

const LOGS: AuditLogResponse[] = [
  {
    id: 1,
    userId: 2,
    action: "USER_CREATED",
    entityType: "User",
    entityId: 2,
    oldValue: null,
    newValue: "ada@company.com",
    ipAddress: "127.0.0.1",
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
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

function renderDetail(id = 2) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <UserDetail userId={id} />
    </QueryClientProvider>,
  );
}

describe("UserDetail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAdminUser.mockImplementation(async (id: number) => {
      const found = USERS.find((user) => user.id === id);
      if (!found) throw new Error("User not found");
      return found;
    });
    mocks.getAdminUsers.mockResolvedValue(USERS);
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.getRecentUserLogs.mockResolvedValue(LOGS);
    mocks.getAllAuditLogs.mockResolvedValue(LOGS);
    mocks.updateAdminUser.mockResolvedValue({
      ...USERS[1],
      departmentId: 8,
      departmentName: "Finance",
    });
    mocks.updateAdminUserRoles.mockResolvedValue({
      ...USERS[1],
      roles: ["ROLE_AGENT"],
    });
    mocks.updateAdminUserStatus.mockResolvedValue({
      ...USERS[1],
      status: "INACTIVE",
    });
  });

  it("renders account details, roles, department, login and recent activity", async () => {
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to users" })).toHaveAttribute(
      "href",
      "/admin/users",
    );
    expect(screen.getAllByText("ada@company.com").length).toBeGreaterThan(0);
    expect(screen.getAllByText("IT Operations").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
    expect(screen.getByText("Dec 1, 2026")).toBeInTheDocument();
    expect(screen.getAllByText(/Dec 19, 2026/).length).toBeGreaterThan(0);

    const roles = screen.getByRole("group", { name: "Roles" });
    expect(within(roles).getByRole("checkbox", { name: "Employee" })).toBeChecked();
    expect(within(roles).getByRole("checkbox", { name: "Agent" })).toBeChecked();
    expect(within(roles).getByRole("checkbox", { name: "Administrator" })).not.toBeChecked();

    const activity = screen.getByRole("table", { name: "Recent activity" });
    expect(within(activity).getByText("User Login")).toBeInTheDocument();
    expect(within(activity).getByText("User Created")).toBeInTheDocument();
    expect(within(activity).getAllByText("Ada Lovelace").length).toBeGreaterThan(0);
  });

  it("updates roles through PATCH /roles", async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" });

    const roles = screen.getByRole("group", { name: "Roles" });
    await user.click(within(roles).getByRole("checkbox", { name: "Employee" }));
    await user.click(screen.getByRole("button", { name: "Save Roles" }));

    await waitFor(() =>
      expect(mocks.updateAdminUserRoles).toHaveBeenCalledWith(2, ["ROLE_AGENT"]),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Roles updated");
  });

  it("blocks removing the administrator role from the last active admin", async () => {
    const user = userEvent.setup();
    mocks.getAdminUser.mockResolvedValueOnce(USERS[0]);
    renderDetail(1);
    await screen.findByRole("heading", { level: 1, name: "Admin One" });

    const roles = screen.getByRole("group", { name: "Roles" });
    await user.click(
      within(roles).getByRole("checkbox", { name: "Administrator" }),
    );
    await user.click(screen.getByRole("button", { name: "Save Roles" }));

    expect(mocks.toastError).toHaveBeenCalledWith(LAST_ADMIN_MESSAGE);
    expect(mocks.updateAdminUserRoles).not.toHaveBeenCalled();
  });

  it("changes department through PUT /users/{id} with profile fields", async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" });

    await user.selectOptions(screen.getByLabelText("Department"), "8");
    await user.click(screen.getByRole("button", { name: "Save Department" }));

    await waitFor(() =>
      expect(mocks.updateAdminUser).toHaveBeenCalledWith(2, {
        fullName: "Ada Lovelace",
        email: "ada@company.com",
        departmentId: 8,
      }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Department updated");
  });

  it("requires confirmation before deactivating a user", async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" });

    await user.click(screen.getByRole("button", { name: "Deactivate Account" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Deactivate user?",
    });
    expect(within(dialog).getByText(/Ada Lovelace/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(mocks.updateAdminUserStatus).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Deactivate Account" }));
    const confirm = await screen.findByRole("dialog", {
      name: "Deactivate user?",
    });
    await user.click(within(confirm).getByRole("button", { name: "Deactivate" }));

    await waitFor(() =>
      expect(mocks.updateAdminUserStatus).toHaveBeenCalledWith(2, "INACTIVE"),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("User deactivated");
  });

  it("blocks deactivating the last active administrator", async () => {
    const user = userEvent.setup();
    mocks.getAdminUser.mockResolvedValueOnce(USERS[0]);
    renderDetail(1);
    await screen.findByRole("heading", { level: 1, name: "Admin One" });

    await user.click(screen.getByRole("button", { name: "Deactivate Account" }));

    expect(mocks.toastError).toHaveBeenCalledWith(LAST_ADMIN_MESSAGE);
    expect(mocks.updateAdminUserStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps user details available when activity cannot load", async () => {
    mocks.getRecentUserLogs.mockRejectedValueOnce(new Error("Audit unavailable"));
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Could not load recent activity" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Audit unavailable")).toBeInTheDocument();
  });

  it("keeps user details available when departments cannot load", async () => {
    mocks.getDepartments.mockRejectedValueOnce(new Error("Departments down"));
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Ada Lovelace" }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not load departments",
    );
  });

  it("blocks deactivating the last admin even when the users snapshot is missing them", async () => {
    const user = userEvent.setup();
    mocks.getAdminUser.mockResolvedValueOnce(USERS[0]);
    mocks.getAdminUsers.mockResolvedValueOnce([USERS[1]]);
    renderDetail(1);
    await screen.findByRole("heading", { level: 1, name: "Admin One" });

    await user.click(screen.getByRole("button", { name: "Deactivate Account" }));

    expect(mocks.toastError).toHaveBeenCalledWith(LAST_ADMIN_MESSAGE);
    expect(mocks.updateAdminUserStatus).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows loading and error states", async () => {
    mocks.getAdminUser.mockRejectedValueOnce(new Error("User not found"));
    const user = userEvent.setup();
    renderDetail(999);

    expect(
      screen.getByRole("status", { name: "Loading user" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Could not load user" }),
    ).toBeInTheDocument();
    expect(screen.getByText("User not found")).toBeInTheDocument();

    mocks.getAdminUser.mockResolvedValueOnce(USERS[1]);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("table", { name: "Recent activity" }),
    ).toBeInTheDocument();
  });
});
