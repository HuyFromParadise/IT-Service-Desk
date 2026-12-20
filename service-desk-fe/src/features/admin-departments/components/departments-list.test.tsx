import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DepartmentResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { DepartmentsList } from "./departments-list";

const mocks = vi.hoisted(() => ({
  getDepartments: vi.fn(),
  getAdminUsers: vi.fn(),
  getAdminTickets: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getDepartments: mocks.getDepartments,
}));

vi.mock("@/features/admin-users/api", () => ({
  getAdminUsers: mocks.getAdminUsers,
}));

vi.mock("@/features/admin-dashboard/api", () => ({
  getAdminTickets: mocks.getAdminTickets,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 1,
    name: "Engineering",
    description: "Builds the product",
    userCount: 3,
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
    id: 2,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_AGENT", "ROLE_EMPLOYEE"],
  },
  {
    id: 3,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "INACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_EMPLOYEE"],
  },
  {
    id: 4,
    fullName: "Katherine Johnson",
    email: "katherine@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Human Resources",
    roles: ["ROLE_MANAGER", "ROLE_AGENT"],
  },
];

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `TKT-${id}`,
    title: `Ticket ${id}`,
    description: "Description",
    categoryId: null,
    categoryName: null,
    priority: "MEDIUM",
    status: "OPEN",
    createdById: 1,
    createdByName: "Grace Hopper",
    assignedToId: 2,
    assignedToName: "Ada Lovelace",
    departmentId: 1,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: "N/A",
    createdAt: "2026-12-12T08:00:00.000Z",
    updatedAt: "2026-12-12T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, { status: "OPEN" }),
  ticket(2, { status: "RESOLVED" }),
  ticket(3, {
    status: "IN_PROGRESS",
    departmentId: 2,
    departmentName: "Human Resources",
  }),
];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DepartmentsList />
    </QueryClientProvider>,
  );
}

function departmentsTable() {
  return screen.getByRole("table", { name: "departments" });
}

function rowFor(name: string) {
  return within(departmentsTable()).getByText(name).closest("tr") as HTMLElement;
}

describe("DepartmentsList", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.getAdminUsers.mockResolvedValue(USERS);
    mocks.getAdminTickets.mockResolvedValue(TICKETS);
  });

  it("renders summary cards, derived columns and row actions", async () => {
    renderList();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Departments" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/browser/i);
    expect(
      screen.getByRole("link", { name: "Create Department" }),
    ).toHaveAttribute("href", "/admin/departments/new");

    const summary = screen.getByRole("region", {
      name: "Department summary",
    });
    expect(within(summary).getByText("Total Departments")).toBeInTheDocument();
    expect(within(summary).getByText("Active Tickets")).toBeInTheDocument();

    const table = await screen.findByRole("table", { name: "departments" });
    const engineering = (await within(table).findByText("Engineering")).closest(
      "tr",
    ) as HTMLElement;
    expect(within(engineering).getByText("ENGINEERING")).toBeInTheDocument();
    expect(within(engineering).getByText("Grace Hopper")).toBeInTheDocument();
    expect(
      within(engineering).getByRole("link", { name: "Engineering" }),
    ).toHaveAttribute("href", "/admin/departments/1");
    expect(
      within(engineering).getByRole("link", { name: "Edit Engineering" }),
    ).toHaveAttribute("href", "/admin/departments/1/edit");
    expect(
      within(engineering).getByRole("button", {
        name: "Deactivate Engineering",
      }),
    ).toBeInTheDocument();
  });

  it("deactivates a department after confirming the active-ticket impact", async () => {
    const user = userEvent.setup();
    renderList();

    const row = await waitFor(() => {
      const engineering = rowFor("Engineering");
      expect(within(engineering).getByText("Active")).toBeInTheDocument();
      return engineering;
    });

    await user.click(
      within(row).getByRole("button", { name: "Deactivate Engineering" }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", {
        name: "Deactivate department?",
      }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/1 active ticket/i)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/backend does not support department status/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    await waitFor(() => {
      expect(
        within(rowFor("Engineering")).getByText("Inactive"),
      ).toBeInTheDocument();
    });
    expect(
      JSON.parse(
        window.localStorage.getItem(
          "servicedesk.admin-departments.statuses.v1",
        ) ?? "{}",
      ),
    ).toEqual({ "1": "INACTIVE" });
    expect(mocks.toastSuccess).toHaveBeenCalled();
  });

  it("uses a stored browser preference to mark a department inactive", async () => {
    window.localStorage.setItem(
      "servicedesk.admin-departments.statuses.v1",
      JSON.stringify({ "1": "INACTIVE" }),
    );
    renderList();

    await waitFor(() => {
      expect(
        within(rowFor("Engineering")).getByText("Inactive"),
      ).toBeInTheDocument();
    });
  });

  it("shows a full error with retry when the ticket source fails", async () => {
    mocks.getAdminTickets.mockRejectedValueOnce(new Error("Tickets down"));
    renderList();

    expect(
      await screen.findByRole("heading", {
        name: "Could not load departments",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
