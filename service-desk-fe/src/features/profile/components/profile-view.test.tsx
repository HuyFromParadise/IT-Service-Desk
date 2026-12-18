import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type {
  AgentDashboardResponse,
  EmployeeDashboardResponse,
  UserDetailResponse,
  UserResponse,
} from "@/types/api";
import { readProfileAvatar, readProfilePhone } from "../local-preferences";
import { AgentProfile } from "./agent-profile";
import { EmployeeProfile } from "./employee-profile";

const mocks = vi.hoisted(() => ({
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  getAgentDashboard: vi.fn(),
  getEmployeeDashboard: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getProfile: mocks.getProfile,
  updateProfile: mocks.updateProfile,
  changePassword: mocks.changePassword,
}));

vi.mock("@/features/dashboard/api", () => ({
  getAgentDashboard: mocks.getAgentDashboard,
  getEmployeeDashboard: mocks.getEmployeeDashboard,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const AGENT_DETAIL: UserDetailResponse = {
  id: 11,
  fullName: "Grace Hopper",
  email: "grace@company.com",
  status: "ACTIVE",
  departmentId: 1,
  departmentName: "IT",
  roles: ["ROLE_AGENT"],
};

const EMPLOYEE_DETAIL: UserDetailResponse = {
  id: 7,
  fullName: "Ada Lovelace",
  email: "ada@company.com",
  status: "ACTIVE",
  departmentId: 2,
  departmentName: "Finance",
  roles: ["ROLE_EMPLOYEE"],
};

const AGENT_STATS: AgentDashboardResponse = {
  assignedTickets: 7,
  inProgressTickets: 3,
  resolvedTickets: 12,
  overdueAssignedTickets: 2,
};

const EMPLOYEE_STATS: EmployeeDashboardResponse = {
  myTotalTickets: 5,
  openTickets: 2,
  resolvedTickets: 3,
  recentActivity: [],
};

function setSession(user: UserResponse, activeRole: UserResponse["roles"][number]) {
  useAuthStore.setState({
    user,
    activeRole: activeRole === "ROLE_AGENT" ? "AGENT" : "EMPLOYEE",
    hydrated: true,
  });
}

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("AgentProfile", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    setSession(
      {
        id: 11,
        fullName: "Grace Hopper",
        email: "grace@company.com",
        status: "ACTIVE",
        departmentName: "IT",
        roles: ["ROLE_AGENT"],
      },
      "ROLE_AGENT",
    );
    mocks.getProfile.mockResolvedValue(AGENT_DETAIL);
    mocks.getAgentDashboard.mockResolvedValue(AGENT_STATS);
    mocks.updateProfile.mockImplementation(
      async (
        _id: number,
        payload: { fullName: string; email: string },
      ) =>
        ({
          ...AGENT_DETAIL,
          fullName: payload.fullName,
          email: payload.email,
        }) satisfies UserDetailResponse,
    );
  });

  it("shows the profile with read-only account fields disabled and agent stats", async () => {
    renderWithQuery(<AgentProfile />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "My Profile" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Grace Hopper" })).toBeInTheDocument();

    const details = screen.getByRole("region", { name: "Profile Details" });
    expect(within(details).getByLabelText("Full Name")).toHaveValue(
      "Grace Hopper",
    );
    expect(within(details).getByLabelText("Full Name")).toBeEnabled();
    expect(within(details).getByLabelText("Phone Number")).toBeEnabled();
    expect(within(details).getByLabelText("Phone Number")).toHaveValue("");

    for (const [label, value] of [
      ["Email", "grace@company.com"],
      ["Employee Code", "EMP-00011"],
      ["Department", "IT"],
      ["Role", "Support Agent"],
      ["Account Status", "Active"],
    ] as const) {
      const field = within(details).getByLabelText(label);
      expect(field).toBeDisabled();
      expect(field).toHaveValue(value);
    }

    const stats = await screen.findByRole("region", {
      name: "Assigned Ticket Statistics",
    });
    expect(within(stats).getByText("Assigned Tickets")).toBeInTheDocument();
    expect(within(stats).getByText("7")).toBeInTheDocument();
    expect(within(stats).getByText("In Progress")).toBeInTheDocument();
    expect(within(stats).getByText("3")).toBeInTheDocument();
    expect(within(stats).getByText("Resolved")).toBeInTheDocument();
    expect(within(stats).getByText("12")).toBeInTheDocument();
    expect(within(stats).getByText("Overdue")).toBeInTheDocument();
    expect(within(stats).getByText("2")).toBeInTheDocument();
    expect(mocks.getEmployeeDashboard).not.toHaveBeenCalled();

    expect(
      screen.getByRole("region", { name: "Change Password" }),
    ).toBeInTheDocument();
  });

  it("shows a loading state and an error state with retry", async () => {
    const never = new Promise<UserDetailResponse>(() => {});
    mocks.getProfile
      .mockReturnValueOnce(never)
      .mockRejectedValueOnce(new Error("Profile unavailable"))
      .mockResolvedValueOnce(AGENT_DETAIL);
    renderWithQuery(<AgentProfile />);

    expect(
      screen.getByRole("status", { name: "Loading profile" }),
    ).toBeInTheDocument();
  });

  it("shows an error state and retries the profile request", async () => {
    const user = userEvent.setup();
    mocks.getProfile
      .mockRejectedValueOnce(new Error("Profile unavailable"))
      .mockResolvedValueOnce(AGENT_DETAIL);
    renderWithQuery(<AgentProfile />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load profile");
    expect(alert).toHaveTextContent("Profile unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "My Profile" }),
    ).toBeInTheDocument();
    expect(mocks.getProfile).toHaveBeenCalledTimes(2);
  });

  it("updates the name through the API and stores the phone locally", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AgentProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    const name = screen.getByLabelText("Full Name");
    await user.clear(name);
    await user.type(name, "  Grace B. Hopper  ");
    await user.type(screen.getByLabelText("Phone Number"), "+1 555 010 9999");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(mocks.updateProfile).toHaveBeenCalledWith(11, {
        fullName: "Grace B. Hopper",
        email: "grace@company.com",
        departmentId: 1,
      }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Profile updated");
    expect(useAuthStore.getState().user?.fullName).toBe("Grace B. Hopper");
    expect(readProfilePhone(11)).toBe("+1 555 010 9999");
    expect(screen.getByLabelText("Full Name")).toHaveValue("Grace B. Hopper");
  });

  it("blocks an empty name or invalid phone without calling the API", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AgentProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    await user.clear(screen.getByLabelText("Full Name"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Full name is required")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Full Name"), "Grace Hopper");
    await user.type(screen.getByLabelText("Phone Number"), "abc");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(
      await screen.findByText("Enter a valid phone number"),
    ).toBeInTheDocument();
    expect(mocks.updateProfile).not.toHaveBeenCalled();
  });

  it("shows an API error inline when saving fails", async () => {
    const user = userEvent.setup();
    mocks.updateProfile.mockRejectedValueOnce(new Error("Email already in use"));
    renderWithQuery(<AgentProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email already in use",
    );
    expect(mocks.toastError).toHaveBeenCalledWith("Email already in use");
  });

  it("accepts a valid avatar upload and removes it", async () => {
    const user = userEvent.setup();
    renderWithQuery(<AgentProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    const file = new File(["avatar"], "avatar.png", { type: "image/png" });
    await user.upload(screen.getByLabelText("Upload avatar"), file);

    await waitFor(() =>
      expect(readProfileAvatar(11)).toMatch(/^data:image\/png;base64,/),
    );
    const remove = screen.getByRole("button", { name: "Remove avatar" });
    await user.click(remove);
    expect(readProfileAvatar(11)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Remove avatar" }),
    ).not.toBeInTheDocument();
  });

  it("rejects an unsupported avatar type", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderWithQuery(<AgentProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    const file = new File(["avatar"], "avatar.gif", { type: "image/gif" });
    await user.upload(screen.getByLabelText("Upload avatar"), file);

    expect(
      await screen.findByText("Avatar must be a PNG, JPG, or WebP image."),
    ).toBeInTheDocument();
    expect(readProfileAvatar(11)).toBeNull();
  });

  it("keeps the profile usable when statistics fail", async () => {
    mocks.getAgentDashboard.mockRejectedValueOnce(
      new Error("Stats unavailable"),
    );
    renderWithQuery(<AgentProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    const stats = screen.getByRole("region", {
      name: "Assigned Ticket Statistics",
    });
    expect(await within(stats).findByRole("alert")).toHaveTextContent(
      "Could not load ticket statistics",
    );
    expect(within(stats).getByRole("alert")).toHaveTextContent(
      "Stats unavailable",
    );
    expect(screen.getByLabelText("Full Name")).toHaveValue("Grace Hopper");
  });
});

describe("EmployeeProfile", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    setSession(
      {
        id: 7,
        fullName: "Ada Lovelace",
        email: "ada@company.com",
        status: "ACTIVE",
        departmentName: "Finance",
        roles: ["ROLE_EMPLOYEE"],
      },
      "ROLE_EMPLOYEE",
    );
    mocks.getProfile.mockResolvedValue(EMPLOYEE_DETAIL);
    mocks.getEmployeeDashboard.mockResolvedValue(EMPLOYEE_STATS);
  });

  it("shows employee details with read-only fields and employee ticket stats", async () => {
    renderWithQuery(<EmployeeProfile />);
    await screen.findByRole("heading", { level: 1, name: "My Profile" });

    const details = screen.getByRole("region", { name: "Profile Details" });
    expect(within(details).getByLabelText("Email")).toBeDisabled();
    expect(within(details).getByLabelText("Employee Code")).toHaveValue(
      "EMP-00007",
    );
    expect(within(details).getByLabelText("Department")).toHaveValue("Finance");
    expect(within(details).getByLabelText("Role")).toHaveValue("Employee");
    expect(within(details).getByLabelText("Full Name")).toBeEnabled();
    expect(within(details).getByLabelText("Phone Number")).toBeEnabled();

    const stats = await screen.findByRole("region", {
      name: "My Ticket Statistics",
    });
    expect(within(stats).getByText("My Tickets")).toBeInTheDocument();
    expect(within(stats).getByText("5")).toBeInTheDocument();
    expect(within(stats).getByText("Open")).toBeInTheDocument();
    expect(within(stats).getByText("2")).toBeInTheDocument();
    expect(within(stats).getByText("Resolved")).toBeInTheDocument();
    expect(within(stats).getByText("3")).toBeInTheDocument();
    expect(mocks.getAgentDashboard).not.toHaveBeenCalled();
  });
});
