import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  DepartmentResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { DepartmentDetail } from "./department-detail";

const mocks = vi.hoisted(() => ({
  getDepartment: vi.fn(),
  getAdminUsers: vi.fn(),
  getAdminTickets: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getDepartment: mocks.getDepartment,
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

const DEPARTMENT: DepartmentResponse = {
  id: 1,
  name: "Engineering",
  description: "Builds the product",
  userCount: 3,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-10T08:00:00.000Z",
};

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
    roles: ["ROLE_AGENT"],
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
    id: 9,
    fullName: "Other Person",
    email: "other@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Finance",
    roles: ["ROLE_AGENT"],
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
    priority: "HIGH",
    status: "OPEN",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: 2,
    assignedToName: "Ada Lovelace",
    departmentId: 1,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: "N/A",
    createdAt: `2026-12-1${id}T08:00:00.000Z`,
    updatedAt: `2026-12-1${id}T09:00:00.000Z`,
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, { status: "OPEN" }),
  ticket(2, { status: "RESOLVED", resolvedAt: "2026-12-13T08:00:00.000Z" }),
  ticket(3, {
    status: "IN_PROGRESS",
    departmentId: 2,
    departmentName: "Finance",
  }),
];

function renderDetail(departmentId = 1) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DepartmentDetail departmentId={departmentId} />
    </QueryClientProvider>,
  );
}

function cardFor(title: string) {
  return screen.getByText(title).closest("[data-slot='card']") as HTMLElement;
}

describe("DepartmentDetail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
    mocks.getDepartment.mockResolvedValue(DEPARTMENT);
    mocks.getAdminUsers.mockResolvedValue(USERS);
    mocks.getAdminTickets.mockResolvedValue(TICKETS);
  });

  it("renders info, matching counts, members and recent tickets", async () => {
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Engineering" }),
    ).toBeInTheDocument();
    expect(screen.getByText("ENGINEERING")).toBeInTheDocument();
    expect(screen.getByText("Builds the product")).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "Department information" }),
      ).getByText("Grace Hopper"),
    ).toBeInTheDocument();

    const statistics = screen.getByRole("region", {
      name: "Department statistics",
    });
    expect(within(statistics).getByText("Total Members")).toBeInTheDocument();
    expect(
      within(cardFor("Total Members")).getByText("3"),
    ).toBeInTheDocument();
    expect(within(cardFor("Agents")).getByText("1")).toBeInTheDocument();

    expect(within(cardFor("Active Tickets")).getByText("1")).toBeInTheDocument();
    expect(
      within(cardFor("Resolved Tickets")).getByText("1"),
    ).toBeInTheDocument();

    const members = await screen.findByRole("table", {
      name: "department members",
    });
    expect(await within(members).findByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(members).queryByText("Other Person")).not.toBeInTheDocument();

    const tickets = await screen.findByRole("table", {
      name: "recent department tickets",
    });
    expect(await within(tickets).findByText("TKT-2")).toBeInTheDocument();
    expect(within(tickets).queryByText("TKT-3")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View all department tickets" }),
    ).toHaveAttribute("href", "/admin/tickets?departmentId=1");
  });

  it("deactivates with a confirmation that explains active-ticket impact", async () => {
    const user = userEvent.setup();
    renderDetail();

    await screen.findByRole("heading", {
      level: 1,
      name: "Engineering",
    });
    await user.click(
      screen.getByRole("button", { name: "Deactivate Department" }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/1 active ticket/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => {
      expect(screen.getByText("Inactive")).toBeInTheDocument();
    });
    expect(
      JSON.parse(
        window.localStorage.getItem(
          "servicedesk.admin-departments.statuses.v1",
        ) ?? "{}",
      ),
    ).toEqual({ "1": "INACTIVE" });
  });

  it("keeps department info visible when members and tickets fail", async () => {
    mocks.getAdminUsers.mockRejectedValueOnce(new Error("Users unavailable"));
    mocks.getAdminTickets.mockRejectedValueOnce(new Error("Tickets unavailable"));
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Engineering" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        name: "Could not load department members",
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        name: "Could not load recent department tickets",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Try again" }).length).toBe(2);
  });

  it("shows a full error when the department itself cannot load", async () => {
    mocks.getDepartment.mockRejectedValueOnce(new Error("Department missing"));
    renderDetail();

    expect(
      await screen.findByRole("heading", { name: "Could not load department" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to departments" }),
    ).toHaveAttribute("href", "/admin/departments");
  });
});
