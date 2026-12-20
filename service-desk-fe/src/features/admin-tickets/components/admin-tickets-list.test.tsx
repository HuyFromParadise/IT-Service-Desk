import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CategoryResponse,
  DepartmentResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { AdminTicketsList } from "./admin-tickets-list";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/admin/tickets",
    search: "",
  };
  return {
    state,
    replace: vi.fn((url: string) => {
      const [path, query = ""] = url.split("?");
      state.pathname = path;
      state.search = query ? `?${query}` : "";
      for (const listener of listeners) listener();
    }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
});

vi.mock("next/navigation", async () => {
  const React = await import("react");
  return {
    useRouter: () => ({ replace: nav.replace }),
    usePathname: () =>
      React.useSyncExternalStore(nav.subscribe, () => nav.state.pathname),
    useSearchParams: () => {
      const search = React.useSyncExternalStore(
        nav.subscribe,
        () => nav.state.search,
      );
      return React.useMemo(() => new URLSearchParams(search), [search]);
    },
  };
});

const mocks = vi.hoisted(() => ({
  getAdminTickets: vi.fn(),
  getDepartments: vi.fn(),
  getCategories: vi.fn(),
  getAdminUsers: vi.fn(),
}));

vi.mock("@/features/admin-dashboard/api", () => ({
  getAdminTickets: mocks.getAdminTickets,
}));

vi.mock("@/features/admin-departments/api", () => ({
  getDepartments: mocks.getDepartments,
}));

vi.mock("@/features/admin-categories/api", () => ({
  getCategories: mocks.getCategories,
}));

vi.mock("@/features/admin-users/api", () => ({
  getAdminUsers: mocks.getAdminUsers,
}));

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Issue ${id}`,
    description: `Details for issue ${id}`,
    categoryId: 1,
    categoryName: "Hardware",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 7,
    createdByName: "Bob Builder",
    assignedToId: null,
    assignedToName: null,
    departmentId: 1,
    departmentName: "Engineering",
    resolutionNote: null,
    slaDueAt: "2099-01-01T00:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-05T10:00:00.000Z",
    updatedAt: "2026-12-05T12:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, {
    status: "NEW",
    priority: "CRITICAL",
    slaStatus: "BREACHED",
    slaDueAt: "2026-12-01T00:00:00.000Z",
    categoryId: 1,
    categoryName: "Hardware",
    departmentId: 1,
    departmentName: "Engineering",
  }),
  ticket(2, {
    status: "RESOLVED",
    priority: "HIGH",
    slaStatus: "MET",
    categoryId: 2,
    categoryName: "Network",
    departmentId: 2,
    departmentName: "Finance",
    createdById: 8,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-04T10:00:00.000Z",
    updatedAt: "2026-12-04T12:00:00.000Z",
  }),
  ticket(3, {
    status: "IN_PROGRESS",
    priority: "LOW",
    slaStatus: "ON_TRACK",
    categoryId: 3,
    categoryName: "Email",
    departmentId: 3,
    departmentName: "Operations",
    createdById: 8,
    createdByName: "Ada Lovelace",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-03T12:00:00.000Z",
  }),
];

const DEPARTMENTS: DepartmentResponse[] = [
  {
    id: 1,
    name: "Engineering",
    description: null,
    userCount: 2,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
    name: "Finance",
    description: null,
    userCount: 1,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 3,
    name: "Operations",
    description: null,
    userCount: 1,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
];

const CATEGORIES: CategoryResponse[] = [
  {
    id: 1,
    name: "Hardware",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
    name: "Network",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 3,
    name: "Email",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 4,
    name: "Legacy",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: false,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
];

const USERS: UserDetailResponse[] = [
  {
    id: 7,
    fullName: "Bob Builder",
    email: "bob@company.com",
    status: "ACTIVE",
    departmentId: 1,
    departmentName: "Engineering",
    roles: ["ROLE_EMPLOYEE"],
  },
  {
    id: 8,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Finance",
    roles: ["ROLE_EMPLOYEE"],
  },
  {
    id: 11,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Finance",
    roles: ["ROLE_AGENT"],
  },
  {
    id: 12,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "ACTIVE",
    departmentId: 3,
    departmentName: "Operations",
    roles: ["ROLE_AGENT"],
  },
];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminTicketsList />
    </QueryClientProvider>,
  );
}

function ticketsTable() {
  return screen.getByRole("table", { name: "All tickets" });
}

describe("AdminTicketsList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.search = "";
    mocks.getAdminTickets.mockResolvedValue(TICKETS);
    mocks.getDepartments.mockResolvedValue(DEPARTMENTS);
    mocks.getCategories.mockResolvedValue(CATEGORIES);
    mocks.getAdminUsers.mockResolvedValue(USERS);
  });

  it("renders summary cards, full filter panel, table columns and read-only row actions", async () => {
    renderList();

    expect(
      await screen.findByRole("heading", { level: 1, name: "All Tickets" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/read-only/i);

    const summary = await screen.findByRole("region", {
      name: "Ticket summary",
    });
    for (const label of [
      "Total Tickets",
      "New Tickets",
      "In Progress",
      "Waiting for Employee",
      "Resolved",
      "Closed",
      "Overdue",
    ]) {
      expect(within(summary).getByText(label)).toBeInTheDocument();
    }

    expect(screen.getByLabelText("Ticket number")).toBeInTheDocument();
    expect(screen.getByLabelText("Keyword")).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toBeInTheDocument();
    expect(screen.getByLabelText("Priority")).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getByLabelText("Assigned agent")).toBeInTheDocument();
    expect(screen.getByLabelText("Created by")).toBeInTheDocument();
    expect(screen.getByLabelText("SLA status")).toBeInTheDocument();
    expect(screen.getByText("Date range")).toBeInTheDocument();

    const table = await screen.findByRole("table", { name: "All tickets" });
    for (const header of [
      "Ticket Number",
      "Subject",
      "Category",
      "Department",
      "Created By",
      "Assigned Agent",
      "Priority",
      "Status",
      "SLA Status",
      "Created At",
      "Updated At",
      "Actions",
    ]) {
      expect(
        within(table).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    const row = within(table).getByText("SD-1001").closest("tr") as HTMLElement;
    expect(within(row).getByText("Engineering")).toBeInTheDocument();
    expect(within(row).getByText("Bob Builder")).toBeInTheDocument();
    expect(
      within(row).getByRole("link", { name: "View details for SD-1001" }),
    ).toHaveAttribute("href", "/admin/tickets?ticket=1");
    expect(
      within(row).getByRole("link", { name: "View history for SD-1001" }),
    ).toHaveAttribute("href", "/admin/tickets?ticket=1&section=history");
    expect(
      within(row).getByRole("link", { name: "View department for SD-1001" }),
    ).toHaveAttribute("href", "/admin/departments/1");
    expect(
      within(row).queryByRole("button", {
        name: /assign|change priority|change status|resolve|close/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("filters tickets by SLA status", async () => {
    const user = userEvent.setup();
    renderList();

    await screen.findByRole("table", { name: "All tickets" });
    await user.selectOptions(screen.getByLabelText("SLA status"), "BREACHED");

    await waitFor(() => {
      const table = ticketsTable();
      expect(within(table).getByText("SD-1001")).toBeInTheDocument();
      expect(within(table).queryByText("SD-1002")).not.toBeInTheDocument();
      expect(within(table).queryByText("SD-1003")).not.toBeInTheDocument();
    });
    expect(nav.state.search).toContain("slaStatus=BREACHED");
  });

  it("honours deep-link filters such as category and department", async () => {
    nav.state.search = "?categoryId=1&departmentId=1";
    renderList();

    const table = await screen.findByRole("table", { name: "All tickets" });
    expect(within(table).getByText("SD-1001")).toBeInTheDocument();
    expect(within(table).queryByText("SD-1002")).not.toBeInTheDocument();
    expect(within(table).queryByText("SD-1003")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toHaveValue("1");
    expect(screen.getByLabelText("Department")).toHaveValue("1");
    const row = within(table).getByText("SD-1001").closest("tr") as HTMLElement;
    const detailLink = within(row).getByRole("link", {
      name: "View details for SD-1001",
    });
    const href = detailLink.getAttribute("href") ?? "";
    expect(href).toContain("ticket=1");
    expect(href).toContain("categoryId=1");
    expect(href).toContain("departmentId=1");
  });

  it("keeps the monitor table available when a filter directory fails", async () => {
    mocks.getDepartments.mockRejectedValueOnce(new Error("Departments down"));
    renderList();

    const table = await screen.findByRole("table", { name: "All tickets" });
    expect(within(table).getByText("SD-1001")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /some department, category or user options could not be loaded/i,
    );
  });

  it("shows a full error state with retry when tickets fail to load", async () => {
    mocks.getAdminTickets.mockRejectedValueOnce(new Error("Tickets down"));
    renderList();

    expect(
      await screen.findByRole("heading", { name: "Could not load tickets" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
