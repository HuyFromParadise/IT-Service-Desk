import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type {
  ManagerDashboardResponse,
  TicketResponse,
  UserDetailResponse,
  UserResponse,
} from "@/types/api";
import { ManagerDashboard } from "./manager-dashboard";

const mocks = vi.hoisted(() => ({
  getManagerDashboard: vi.fn(),
  getDepartmentTickets: vi.fn(),
  getDepartmentAgentRoster: vi.fn(),
  assignDepartmentTicket: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getManagerDashboard: mocks.getManagerDashboard,
  getDepartmentTickets: mocks.getDepartmentTickets,
  getDepartmentAgentRoster: mocks.getDepartmentAgentRoster,
  assignDepartmentTicket: mocks.assignDepartmentTicket,
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

const MANAGER: UserResponse = {
  id: 9,
  fullName: "Morgan Manager",
  email: "morgan@company.com",
  status: "ACTIVE",
  departmentName: "IT Operations",
  roles: ["ROLE_MANAGER"],
};

const DASHBOARD: ManagerDashboardResponse = {
  departmentId: 7,
  departmentName: "IT Operations",
  departmentTickets: 5,
  openTickets: 3,
  unassignedTickets: 1,
  overdueTickets: 1,
  agentWorkload: [
    {
      agentId: 11,
      agentName: "Grace Hopper",
      agentEmail: "grace@company.com",
      activeTickets: 1,
      inProgressTickets: 1,
      overdueTickets: 0,
    },
    {
      agentId: 12,
      agentName: "Alan Turing",
      agentEmail: "alan@company.com",
      activeTickets: 1,
      inProgressTickets: 0,
      overdueTickets: 1,
    },
  ],
};

const AGENTS: UserDetailResponse[] = [
  {
    id: 11,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
  {
    id: 12,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
];

const HOUR = 60 * 60 * 1000;
const BASE_NOW = Date.now();

function makeTicket(
  overrides: Partial<TicketResponse> & Pick<TicketResponse, "id" | "ticketNumber" | "title">,
): TicketResponse {
  return {
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: new Date(BASE_NOW + 24 * HOUR).toISOString(),
    slaStatus: null,
    createdAt: new Date(BASE_NOW - 2 * HOUR).toISOString(),
    updatedAt: new Date(BASE_NOW - 2 * HOUR).toISOString(),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  makeTicket({
    id: 1,
    ticketNumber: "TKT-1",
    title: "Laptop won't boot",
    categoryName: "Hardware",
    priority: "HIGH",
    status: "NEW",
    createdById: 2,
    createdByName: "Ada Lovelace",
    createdAt: new Date(BASE_NOW - 2 * HOUR).toISOString(),
    slaDueAt: new Date(BASE_NOW + 24 * HOUR).toISOString(),
  }),
  makeTicket({
    id: 2,
    ticketNumber: "TKT-2",
    title: "VPN disconnects",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: new Date(BASE_NOW - 5 * HOUR).toISOString(),
    slaDueAt: new Date(BASE_NOW + 10 * HOUR).toISOString(),
  }),
  makeTicket({
    id: 3,
    ticketNumber: "TKT-3",
    title: "Mailbox full",
    status: "WAITING_FOR_EMPLOYEE",
    priority: "LOW",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: new Date(BASE_NOW - 8 * HOUR).toISOString(),
    slaDueAt: new Date(BASE_NOW - 3 * HOUR).toISOString(),
  }),
  makeTicket({
    id: 4,
    ticketNumber: "TKT-4",
    title: "Printer jam",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: new Date(BASE_NOW - 30 * HOUR).toISOString(),
    resolvedAt: new Date(BASE_NOW - 20 * HOUR).toISOString(),
    slaDueAt: new Date(BASE_NOW - 10 * HOUR).toISOString(),
  }),
  makeTicket({
    id: 5,
    ticketNumber: "TKT-5",
    title: "Old laptop return",
    status: "CLOSED",
    priority: "CRITICAL",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: new Date(BASE_NOW - 40 * HOUR).toISOString(),
    resolvedAt: new Date(BASE_NOW - 34 * HOUR).toISOString(),
    slaDueAt: new Date(BASE_NOW - 36 * HOUR).toISOString(),
  }),
];

const UPDATED_TICKET: TicketResponse = {
  ...TICKETS[0],
  status: "OPEN",
  assignedToId: 11,
  assignedToName: "Grace Hopper",
};

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <ManagerDashboard />
    </QueryClientProvider>,
  );
  return { ...utils, client };
}

function expectStatCard(region: HTMLElement, title: string, value: string) {
  const titleElement = within(region).getByText(title);
  const card = titleElement.closest('[data-slot="card"]');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(value)).toBeInTheDocument();
}

describe("ManagerDashboard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    useAuthStore.setState({
      user: MANAGER,
      activeRole: "MANAGER",
      hydrated: true,
    });
    mocks.getManagerDashboard.mockResolvedValue(DASHBOARD);
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
    mocks.assignDepartmentTicket.mockResolvedValue(UPDATED_TICKET);
  });

  it("renders the department header, eight cards, charts, tables and agent panel", async () => {
    renderDashboard();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Manager Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("IT Operations")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export Report" })).toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).toBeInTheDocument();
    expect(screen.getByLabelText("End date")).toBeInTheDocument();

    const summary = await screen.findByRole("region", {
      name: "Department summary",
    });
    expectStatCard(summary, "Total Department Tickets", "5");
    expectStatCard(summary, "New Tickets", "1");
    expectStatCard(summary, "Unassigned Tickets", "1");
    expectStatCard(summary, "In Progress Tickets", "1");
    expectStatCard(summary, "Waiting for Employee", "1");
    expectStatCard(summary, "Resolved Tickets", "2");
    expectStatCard(summary, "Overdue Tickets", "1");
    expectStatCard(summary, "SLA Compliance Rate", "60%");

    for (const name of [
      "Tickets by Status",
      "Tickets by Priority",
      "Ticket Volume Over Time",
      "Agent Workload Distribution",
      "Average Resolution Time",
      "SLA Performance",
    ]) {
      expect(
        screen.getByRole("region", { name }),
      ).toBeInTheDocument();
    }

    const statusRegion = screen.getByRole("region", {
      name: "Tickets by Status",
    });
    const statusTable = within(statusRegion).getByRole("table", {
      name: "Tickets by Status data",
    });
    expect(within(statusTable).getByText("Waiting for Employee")).toBeInTheDocument();
    expect(within(statusTable).getByText("In Progress")).toBeInTheDocument();

    const unassigned = screen.getByRole("region", {
      name: "Unassigned Tickets",
    });
    const unassignedTable = within(unassigned).getByRole("table", {
      name: "Unassigned tickets",
    });
    expect(
      within(unassignedTable)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Ticket Number",
      "Subject",
      "Priority",
      "Category",
      "Created By",
      "Created At",
      "SLA Deadline",
      "Action",
    ]);
    const unassignedRow = within(unassignedTable)
      .getByText("TKT-1")
      .closest("tr") as HTMLElement;
    expect(within(unassignedRow).getByText("Laptop won't boot")).toBeInTheDocument();
    expect(within(unassignedRow).getByText("Hardware")).toBeInTheDocument();
    expect(within(unassignedRow).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(
      within(unassignedRow).getByRole("button", {
        name: "Assign ticket TKT-1",
      }),
    ).toBeInTheDocument();

    const overdue = screen.getByRole("region", { name: "Overdue Tickets" });
    const overdueTable = within(overdue).getByRole("table", {
      name: "Overdue tickets",
    });
    expect(
      within(overdueTable)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Ticket Number",
      "Subject",
      "Priority",
      "Assigned Agent",
      "SLA Deadline",
      "Time Overdue",
      "Action",
    ]);
    const overdueRow = within(overdueTable)
      .getByText("TKT-3")
      .closest("tr") as HTMLElement;
    expect(within(overdueRow).getByText("Alan Turing")).toBeInTheDocument();
    expect(within(overdueRow).getByText("Overdue by 3h")).toBeInTheDocument();
    expect(within(overdueRow).getByRole("link", { name: "View ticket TKT-3" })).toHaveAttribute(
      "href",
      "/manager/tickets?ticket=3",
    );

    const performance = screen.getByRole("region", {
      name: "Agent Performance",
    });
    const performanceTable = within(performance).getByRole("table", {
      name: "Agent performance",
    });
    expect(
      within(performanceTable)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Agent Name",
      "Assigned Tickets",
      "In Progress Tickets",
      "Resolved Tickets",
      "Overdue Tickets",
      "Average Resolution Time",
    ]);
    const graceRow = within(performanceTable)
      .getByText("Grace Hopper")
      .closest("tr") as HTMLElement;
    expect(
      within(graceRow)
        .getAllByRole("cell")
        .map((cell) => cell.textContent?.trim()),
    ).toEqual(["Grace Hopper", "1", "1", "1", "0", "10h"]);
    const alanRow = within(performanceTable)
      .getByText("Alan Turing")
      .closest("tr") as HTMLElement;
    expect(
      within(alanRow)
        .getAllByRole("cell")
        .map((cell) => cell.textContent?.trim()),
    ).toEqual(["Alan Turing", "1", "0", "1", "1", "6h"]);
  });

  it("refetches and updates cards and charts consistently when the date range changes", async () => {
    let ticketCalls = 0;
    mocks.getDepartmentTickets.mockImplementation(async () => {
      ticketCalls += 1;
      return ticketCalls >= 3 ? [TICKETS[3]] : TICKETS;
    });

    renderDashboard();
    const summary = await screen.findByRole("region", {
      name: "Department summary",
    });
    expectStatCard(summary, "Total Department Tickets", "5");

    const selectedDate = (() => {
      const date = new Date(TICKETS[3].createdAt);
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${date.getFullYear()}-${month}-${day}`;
    })();

    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: selectedDate },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: selectedDate },
    });

    await waitFor(() => {
      expect(mocks.getDepartmentTickets.mock.calls.length).toBeGreaterThanOrEqual(3);
    });

    await waitFor(() => {
      const updated = screen.getByRole("region", {
        name: "Department summary",
      });
      expectStatCard(updated, "Total Department Tickets", "1");
      expectStatCard(updated, "New Tickets", "0");
      expectStatCard(updated, "Resolved Tickets", "1");
      expectStatCard(updated, "SLA Compliance Rate", "100%");
    });

    const statusRegion = screen.getByRole("region", {
      name: "Tickets by Status",
    });
    const statusTable = within(statusRegion).getByRole("table", {
      name: "Tickets by Status data",
    });
    const resolvedRow = within(statusTable)
      .getByText("Resolved")
      .closest("tr") as HTMLElement;
    expect(within(resolvedRow).getByText("1")).toBeInTheDocument();

    expect(
      within(screen.getByRole("region", { name: "Unassigned Tickets" })).getByText(
        "No unassigned tickets",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Overdue Tickets" })).getByText(
        "No overdue tickets",
      ),
    ).toBeInTheDocument();
  });

  it("shows loading, error and retry states", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.getManagerDashboard.mockImplementation(async () => {
      await gate;
      return DASHBOARD;
    });
    mocks.getDepartmentTickets.mockImplementation(async () => {
      await gate;
      return TICKETS;
    });

    renderDashboard();

    expect(
      screen.getByRole("status", { name: "Loading manager dashboard" }),
    ).toBeInTheDocument();

    await act(async () => {
      release();
    });
    await screen.findByRole("region", { name: "Department summary" });
  });

  it("shows an error with retry and recovers", async () => {
    mocks.getManagerDashboard.mockRejectedValueOnce(
      new Error("Department unavailable"),
    );
    mocks.getDepartmentTickets.mockRejectedValueOnce(
      new Error("Department unavailable"),
    );
    const user = userEvent.setup();

    renderDashboard();

    expect(
      await screen.findByRole("heading", {
        name: "Could not load department dashboard",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Department unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("region", { name: "Department summary" }),
    ).toBeInTheDocument();
  });

  it("assigns an unassigned ticket inline through the agent dialog", async () => {
    const user = userEvent.setup();
    const { client } = renderDashboard();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    const unassigned = await screen.findByRole("region", {
      name: "Unassigned Tickets",
    });
    const unassignedTable = within(unassigned).getByRole("table", {
      name: "Unassigned tickets",
    });
    await user.click(
      within(unassignedTable).getByRole("button", {
        name: "Assign ticket TKT-1",
      }),
    );

    expect(
      await screen.findByRole("heading", { name: "Assign TKT-1" }),
    ).toBeInTheDocument();
    await user.click(
      await screen.findByRole("radio", { name: "Select Grace Hopper" }),
    );
    await user.type(
      screen.getByLabelText("Assignment Note"),
      "Initial triage",
    );
    await user.click(screen.getByRole("button", { name: "Assign Agent" }));

    await waitFor(() => {
      expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
        1,
        11,
        "Initial triage",
      );
    });
    await waitFor(() => {
      expect(mocks.getDepartmentAgentRoster).toHaveBeenCalledWith(7);
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Ticket TKT-1 assigned to Grace Hopper",
    );
    await waitFor(
      () =>
        expect(invalidate).toHaveBeenCalledWith({
          queryKey: ["dashboard", "manager"],
        }),
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["tickets", "manager", "department"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["manager", "department-agent-roster"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["tickets", "manager", "assignment-history"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["ticket-detail", 1],
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("heading", { name: "Assign TKT-1" }),
      ).not.toBeInTheDocument();
    });
  });

  it("shows empty states when the department has no tickets", async () => {
    mocks.getDepartmentTickets.mockResolvedValueOnce([]);
    renderDashboard();

    const summary = await screen.findByRole("region", {
      name: "Department summary",
    });
    expectStatCard(summary, "Total Department Tickets", "0");
    expectStatCard(summary, "SLA Compliance Rate", "—");

    expect(
      within(screen.getByRole("region", { name: "Unassigned Tickets" })).getByText(
        "No unassigned tickets",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Overdue Tickets" })).getByText(
        "No overdue tickets",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Agent Performance" })).getByText(
        "No agent activity",
      ),
    ).toBeInTheDocument();
  });
});
