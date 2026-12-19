import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DepartmentResponse,
  UserDetailResponse,
} from "@/types/api";
import { CreateUserForm } from "./create-user-form";

const mocks = vi.hoisted(() => ({
  createAdminUser: vi.fn(),
  getDepartments: vi.fn(),
  push: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  createAdminUser: mocks.createAdminUser,
  getDepartments: mocks.getDepartments,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 7,
    name: "IT Operations",
    description: "Ops",
    userCount: 2,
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

const CREATED: UserDetailResponse = {
  id: 42,
  fullName: "New Person",
  email: "new.person@company.com",
  status: "ACTIVE",
  departmentId: 7,
  departmentName: "IT Operations",
  roles: ["ROLE_EMPLOYEE", "ROLE_AGENT"],
};

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CreateUserForm />
    </QueryClientProvider>,
  );
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Full Name"), "  New Person  ");
  await user.type(screen.getByLabelText("Email"), "New.Person@Company.com");
  await user.type(screen.getByLabelText("Password"), "Password1");
  await user.type(screen.getByLabelText("Confirm Password"), "Password1");
  await user.selectOptions(screen.getByLabelText("Department"), "7");
  await user.click(screen.getByRole("checkbox", { name: "Agent" }));
}

describe("CreateUserForm", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.createAdminUser.mockResolvedValue(CREATED);
  });

  it("renders all fields, role multi-select and invitation methods", async () => {
    renderForm();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Create User" }),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();

    const temporary = screen.getByRole("radio", {
      name: "Temporary password",
    });
    const emailInvite = screen.getByRole("radio", {
      name: "Email invitation",
    });
    expect(temporary).toBeChecked();
    expect(emailInvite).toBeDisabled();

    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Department")).getByText("IT Operations"),
    ).toBeInTheDocument();

    const roles = screen.getByRole("group", { name: "Roles" });
    for (const label of [
      "User",
      "Employee",
      "Agent",
      "Manager",
      "Administrator",
    ]) {
      expect(within(roles).getByRole("checkbox", { name: label })).toBeInTheDocument();
    }
    expect(within(roles).getByRole("checkbox", { name: "Employee" })).toBeChecked();

    expect(screen.getByRole("button", { name: "Create User" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      "/admin/users",
    );
  });

  it("validates required fields, email, password match and role selection", async () => {
    const user = userEvent.setup();
    renderForm();
    await screen.findByLabelText("Full Name");

    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Confirm Password"), "different");
    await user.click(screen.getByRole("checkbox", { name: "Employee" }));
    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(await screen.findByText("Full name is required.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(
      screen.getByText("Password must be at least 8 characters."),
    ).toBeInTheDocument();
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(screen.getByText("Select at least one role.")).toBeInTheDocument();
    expect(mocks.createAdminUser).not.toHaveBeenCalled();
  });

  it("creates a user and navigates to the detail page", async () => {
    const user = userEvent.setup();
    renderForm();
    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Create User" }));

    await waitFor(() =>
      expect(mocks.createAdminUser).toHaveBeenCalledWith({
        fullName: "New Person",
        email: "new.person@company.com",
        password: "Password1",
        departmentId: 7,
        roles: ["ROLE_EMPLOYEE", "ROLE_AGENT"],
      }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("User created");
    expect(mocks.push).toHaveBeenCalledWith("/admin/users/42");
  });

  it("shows duplicate-email errors inline without leaving the form", async () => {
    const user = userEvent.setup();
    mocks.createAdminUser.mockRejectedValueOnce(new Error("Email already exists"));
    renderForm();
    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email already exists",
    );
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Email")).toHaveValue("New.Person@Company.com");
  });

  it("invalidates user and audit caches after creating a user", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    render(
      <QueryClientProvider client={client}>
        <CreateUserForm />
      </QueryClientProvider>,
    );
    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Create User" }));

    await waitFor(() => expect(mocks.createAdminUser).toHaveBeenCalled());
    await waitFor(() => {
      const keys = invalidateSpy.mock.calls.map(
        ([options]) => options?.queryKey,
      );
      expect(keys).toContainEqual(["admin-users"]);
      expect(keys).toContainEqual(["admin-user"]);
      expect(keys).toContainEqual(["audit-logs"]);
    });
  });

  it("clears the server error when the user edits the form", async () => {
    const user = userEvent.setup();
    mocks.createAdminUser.mockRejectedValueOnce(new Error("Email already exists"));
    renderForm();
    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: "Create User" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email already exists",
    );

    await user.type(screen.getByLabelText("Full Name"), " Jr");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows loading and retry states while departments load", async () => {
    mocks.getDepartments.mockRejectedValueOnce(new Error("Departments down"));
    const user = userEvent.setup();
    renderForm();

    expect(
      screen.getByRole("status", { name: "Loading user form" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Could not load departments" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Departments down")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Full Name")).toBeInTheDocument();
  });
});
