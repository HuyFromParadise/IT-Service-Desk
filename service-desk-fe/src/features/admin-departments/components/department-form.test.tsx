import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DepartmentResponse,
  UserDetailResponse,
} from "@/types/api";
import { DepartmentForm } from "./department-form";

const mocks = vi.hoisted(() => ({
  getDepartments: vi.fn(),
  createDepartment: vi.fn(),
  updateDepartment: vi.fn(),
  getAdminUsers: vi.fn(),
  updateAdminUser: vi.fn(),
  push: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getDepartments: mocks.getDepartments,
  createDepartment: mocks.createDepartment,
  updateDepartment: mocks.updateDepartment,
}));

vi.mock("@/features/admin-users/api", () => ({
  getAdminUsers: mocks.getAdminUsers,
  updateAdminUser: mocks.updateAdminUser,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 1,
    name: "Engineering",
    description: "Builds the product",
    userCount: 2,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-10T08:00:00.000Z",
  },
  {
    id: 2,
    name: "Human Resources",
    description: null,
    userCount: 1,
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
  },
];

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 4,
    fullName: "Katherine Johnson",
    email: "katherine@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Human Resources",
    roles: ["ROLE_MANAGER"],
  },
  {
    id: 2,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_AGENT"],
  },
];

const CREATED: DepartmentResponse = {
  id: 42,
  name: "IT Support",
  description: "Service desk",
  userCount: 0,
  createdAt: "2026-12-20T08:00:00.000Z",
  updatedAt: "2026-12-20T08:00:00.000Z",
};

function renderForm(departmentId?: number) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DepartmentForm departmentId={departmentId} />
    </QueryClientProvider>,
  );
}

describe("DepartmentForm", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.getAdminUsers.mockResolvedValue(USERS);
    mocks.createDepartment.mockResolvedValue(CREATED);
    mocks.updateDepartment.mockResolvedValue({
      ...DEPARTMENTS[0],
      name: "Engineering Platform",
    });
    mocks.updateAdminUser.mockResolvedValue(USERS[0]);
  });

  it("renders all fields and derives the code from the name", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Create Department",
      }),
    ).toBeInTheDocument();

    await user.type(
      await screen.findByLabelText("Department Name"),
      "IT Support",
    );

    expect(screen.getByLabelText("Department Code")).toHaveValue("IT-SUPPORT");
    expect(screen.getByLabelText("Description")).toBeInTheDocument();
    expect(screen.getByLabelText("Department Manager")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Department Manager")).getByText(
        "Grace Hopper",
      ),
    ).toBeInTheDocument();
  });

  it("surfaces a duplicate department code inline without calling the API", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(
      await screen.findByLabelText("Department Name"),
      "Engineer Ops",
    );
    const code = screen.getByLabelText("Department Code");
    await user.clear(code);
    await user.type(code, "engineering");
    await user.click(
      screen.getByRole("button", { name: "Create Department" }),
    );

    expect(
      await screen.findByText("Department code is already in use."),
    ).toBeInTheDocument();
    expect(mocks.createDepartment).not.toHaveBeenCalled();
  });

  it("creates the department, assigns the manager and stores local status", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(
      await screen.findByLabelText("Department Name"),
      "IT Support",
    );
    await user.type(
      screen.getByLabelText("Description"),
      "  Service desk  ",
    );
    await user.selectOptions(
      screen.getByLabelText("Department Manager"),
      "4",
    );
    await user.selectOptions(screen.getByLabelText("Status"), "INACTIVE");
    await user.click(
      screen.getByRole("button", { name: "Create Department" }),
    );

    await waitFor(() => {
      expect(mocks.createDepartment).toHaveBeenCalledWith({
        name: "IT Support",
        description: "Service desk",
      });
    });
    expect(mocks.updateAdminUser).toHaveBeenCalledWith(4, {
      fullName: "Katherine Johnson",
      email: "katherine@company.com",
      departmentId: 42,
    });
    expect(
      JSON.parse(
        window.localStorage.getItem(
          "servicedesk.admin-departments.statuses.v1",
        ) ?? "{}",
      ),
    ).toEqual({ "42": "INACTIVE" });
    expect(mocks.push).toHaveBeenCalledWith("/admin/departments/42");
  });

  it("prefills an existing department and updates it", async () => {
    const user = userEvent.setup();
    renderForm(1);

    const name = await screen.findByLabelText("Department Name");
    expect(name).toHaveValue("Engineering");
    expect(screen.getByLabelText("Department Code")).toHaveValue(
      "ENGINEERING",
    );
    expect(screen.getByLabelText("Description")).toHaveValue(
      "Builds the product",
    );
    expect(screen.getByLabelText("Department Manager")).toHaveValue("1");
    expect(screen.getByLabelText("Status")).toHaveValue("ACTIVE");

    await user.clear(name);
    await user.type(name, "Engineering Platform");
    await user.click(
      screen.getByRole("button", { name: "Save Department" }),
    );

    await waitFor(() => {
      expect(mocks.updateDepartment).toHaveBeenCalledWith(1, {
        name: "Engineering Platform",
        description: "Builds the product",
      });
    });
    expect(mocks.push).toHaveBeenCalledWith("/admin/departments/1");
  });

  it("maps a backend duplicate-name error inline", async () => {
    const user = userEvent.setup();
    mocks.createDepartment.mockRejectedValueOnce({
      status: 400,
      message: "Department already exists: Engineering",
      fieldErrors: {},
    });
    renderForm();

    await user.type(
      await screen.findByLabelText("Department Name"),
      "Engineer Ops",
    );
    await user.click(
      screen.getByRole("button", { name: "Create Department" }),
    );

    const error = await screen.findByText(
      "Department already exists: Engineering",
    );
    expect(error).toHaveAttribute("id", "department-name-error");
    expect(screen.getByLabelText("Department Name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("restores the existing manager after retrying a failed users query", async () => {
    const user = userEvent.setup();
    mocks.getAdminUsers
      .mockRejectedValueOnce(new Error("Users unavailable"))
      .mockResolvedValue(USERS);
    renderForm(1);

    expect(
      await screen.findByText(/Could not load managers/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry managers" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Department Manager")).toHaveValue("1");
    });
  });
});
