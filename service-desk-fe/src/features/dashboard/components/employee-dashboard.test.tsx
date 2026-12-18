import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatLongDate } from "@/lib/format";
import { useAuthStore } from "@/stores/auth-store";
import type {
  EmployeeDashboardResponse,
  RecentActivityDto,
  TicketResponse,
  UserResponse,
} from "@/types/api";
import { EmployeeDashboard } from "./employee-dashboard";

const mocks = vi.hoisted(() => ({
  getEmployeeDashboard: vi.fn(),
  getMyDashboardTickets: vi.fn(),
}));

vi.mock("@/features/dashboard/api", () => ({
  getEmployeeDashboard: mocks.getEmployeeDashboard,
  getMyDashboardTickets: mocks.getMyDashboardTickets,
}));

const EMPLOYEE: UserResponse = {
  id: 7,
  fullName: "Ada Lovelace",
  email: "ada@company.com",
  status: "ACTIVE",
  departmentName: "Finance",
  roles: ["ROLE_EMPLOYEE"],
};

function makeTicket(
  overrides: Partial<TicketResponse> &
    Pick<TicketResponse, "id" | "ticketNumber" | "title">,
): TicketResponse {
  return {
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: EMPLOYEE.id,
    createdByName: EMPLOYEE.fullName,
    assignedToId: null,
    assignedToName: null,
    departmentId: null,
    departmentName: null,
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: new Date().toISOString(),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  makeTicket({
    id: 1,
    ticketNumber: "SD-1001",
    title: "VPN disconnects every 10 minutes",
    categoryName: "Network",
    priority: "HIGH",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-10T09:00:00.000Z",
  }),
  makeTicket({
    id: 2,
    ticketNumber: "SD-1002",
    title: "New starter laptop build",
    categoryName: "Hardware",
    status: "NEW",
    createdAt: "2026-12-11T09:00:00.000Z",
  }),
  makeTicket({
    id: 3,
    ticketNumber: "SD-1003",
    title: "Printer queue stuck on floor 3",
    categoryName: "Hardware",
    status: "IN_PROGRESS",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-12T09:00:00.000Z",
  }),
  makeTicket({
    id: 4,
    ticketNumber: "SD-1004",
    title: "Shared drive permission request",
    categoryName: "Access",
    status: "WAITING_FOR_EMPLOYEE",
    createdAt: "2026-12-13T09:00:00.000Z",
  }),
  makeTicket({
    id: 5,
    ticketNumber: "SD-1005",
    title: "Email account locked",
    categoryName: "Email",
    priority: "CRITICAL",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-14T09:00:00.000Z",
  }),
  makeTicket({
    id: 6,
    ticketNumber: "SD-1006",
    title: "Old laptop return",
    categoryName: "Hardware",
    priority: "LOW",
    status: "CLOSED",
    createdAt: "2026-12-15T09:00:00.000Z",
  }),
];

const RECENT_ACTIVITY: RecentActivityDto[] = [
  {
    historyId: 1,
    ticketId: 1,
    ticketNumber: "SD-1001",
    ticketTitle: "VPN disconnects every 10 minutes",
    actionType: "COMMENT_ADDED",
    fieldName: null,
    oldValue: null,
    newValue: null,
    changedByName: "Grace Hopper",
    createdAt: new Date(Date.now() - 60_000).toISOString(),
  },
  {
    historyId: 2,
    ticketId: 2,
    ticketNumber: "SD-1002",
    ticketTitle: "New starter laptop build",
    actionType: "STATUS_CHANGED",
    fieldName: "status",
    oldValue: "OPEN",
    newValue: "IN_PROGRESS",
    changedByName: "Alan Turing",
    createdAt: new Date(Date.now() - 120_000).toISOString(),
  },
  {
    historyId: 3,
    ticketId: 3,
    ticketNumber: "SD-1003",
    ticketTitle: "Printer queue stuck on floor 3",
    actionType: "ASSIGNED",
    fieldName: "assignedTo",
    oldValue: null,
    newValue: "Grace Hopper",
    changedByName: "Manager",
    createdAt: new Date(Date.now() - 180_000).toISOString(),
  },
  {
    historyId: 4,
    ticketId: 4,
    ticketNumber: "SD-1004",
    ticketTitle: "Shared drive permission request",
    actionType: "RESOLVED",
    fieldName: "status",
    oldValue: "IN_PROGRESS",
    newValue: "RESOLVED",
    changedByName: "Alan Turing",
    createdAt: new Date(Date.now() - 240_000).toISOString(),
  },
];

const SUMMARY: EmployeeDashboardResponse = {
  myTotalTickets: 6,
  openTickets: 4,
  resolvedTickets: 2,
  recentActivity: RECENT_ACTIVITY,
};

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EmployeeDashboard />
    </QueryClientProvider>,
  );
}

function expectStatCard(region: HTMLElement, title: string, value: string) {
  const titleElement = within(region).getByText(title);
  const card = titleElement.closest('[data-slot="card"]');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(value)).toBeInTheDocument();
}

describe("EmployeeDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: EMPLOYEE,
      activeRole: "EMPLOYEE",
      hydrated: true,
    });
    mocks.getEmployeeDashboard.mockResolvedValue(SUMMARY);
    mocks.getMyDashboardTickets.mockResolvedValue(TICKETS);
  });

  it("welcomes the employee, shows today's date and the create CTA", async () => {
    renderDashboard();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Welcome back, Ada Lovelace",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(formatLongDate(new Date()))).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create New Ticket" }),
    ).toHaveAttribute("href", "/employee/create-ticket");

    await screen.findByRole("region", { name: "Ticket summary" });
  });

  it("renders all six summary cards from the dashboard payload and tickets", async () => {
    renderDashboard();

    const summary = await screen.findByRole("region", {
      name: "Ticket summary",
    });

    expectStatCard(summary, "Total My Tickets", "6");
    expectStatCard(summary, "New Tickets", "1");
    expectStatCard(summary, "In Progress", "2");
    expectStatCard(summary, "Waiting for My Response", "1");
    expectStatCard(summary, "Resolved", "1");
    expectStatCard(summary, "Closed", "1");
  });

  it("renders the five most recent tickets with row actions and a view-all link", async () => {
    renderDashboard();

    const region = await screen.findByRole("region", {
      name: "My Recent Tickets",
    });
    const table = within(region).getByRole("table", {
      name: "My recent tickets",
    });

    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Ticket Number",
      "Subject",
      "Category",
      "Priority",
      "Status",
      "Assigned Agent",
      "Created Date",
      "Last Updated",
      "Actions",
    ]);

    const firstRow = within(table)
      .getByText("SD-1001")
      .closest("tr") as HTMLElement;
    expect(
      within(firstRow).getByText("VPN disconnects every 10 minutes"),
    ).toBeInTheDocument();
    expect(within(firstRow).getByText("Network")).toBeInTheDocument();
    expect(within(firstRow).getByText("High")).toBeInTheDocument();
    expect(within(firstRow).getByText("In Progress")).toBeInTheDocument();
    expect(within(firstRow).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(firstRow).getByText("Dec 10, 2026")).toBeInTheDocument();

    expect(within(table).queryByText("SD-1006")).not.toBeInTheDocument();
    expect(
      within(table).getByRole("link", { name: "View ticket SD-1001" }),
    ).toHaveAttribute("href", "/employee/my-requests?ticket=1");
    expect(
      within(region).getByRole("link", { name: "View all" }),
    ).toHaveAttribute("href", "/employee/my-requests");
  });

  it("renders recent activity groups and links each entry to its ticket", async () => {
    renderDashboard();

    const activity = await screen.findByRole("region", {
      name: "Recent Activity",
    });

    expect(within(activity).getByText("New comment")).toBeInTheDocument();
    expect(within(activity).getByText("Status changed")).toBeInTheDocument();
    expect(within(activity).getByText("Agent assignment")).toBeInTheDocument();
    expect(within(activity).getByText("Resolution update")).toBeInTheDocument();

    expect(
      within(activity).getByText("Grace Hopper commented on SD-1001."),
    ).toBeInTheDocument();
    expect(
      within(activity).getByText("SD-1002 moved from Open to In Progress."),
    ).toBeInTheDocument();
    expect(
      within(activity).getByText("Manager assigned SD-1003 to Grace Hopper."),
    ).toBeInTheDocument();
    expect(
      within(activity).getByText("Alan Turing marked SD-1004 as resolved."),
    ).toBeInTheDocument();

    expect(
      within(activity).getByRole("link", {
        name: "SD-1001 · VPN disconnects every 10 minutes",
      }),
    ).toHaveAttribute("href", "/employee/my-requests?ticket=1");
  });

  it("renders the helpful information panel with all four topics", async () => {
    renderDashboard();

    const helpful = await screen.findByRole("region", {
      name: "Helpful Information",
    });

    expect(
      within(helpful).getByText("How to create a support ticket"),
    ).toBeInTheDocument();
    expect(
      within(helpful).getByText("How to respond to IT agents"),
    ).toBeInTheDocument();
    expect(
      within(helpful).getByText("How to track ticket progress"),
    ).toBeInTheDocument();
    expect(
      within(helpful).getByText("IT support guidelines"),
    ).toBeInTheDocument();
  });

  it("renders the zero-state when every count is zero and there is no activity", async () => {
    mocks.getEmployeeDashboard.mockResolvedValueOnce({
      myTotalTickets: 0,
      openTickets: 0,
      resolvedTickets: 0,
      recentActivity: [],
    });
    mocks.getMyDashboardTickets.mockResolvedValueOnce([]);

    renderDashboard();

    const summary = await screen.findByRole("region", {
      name: "Ticket summary",
    });
    for (const title of [
      "Total My Tickets",
      "New Tickets",
      "In Progress",
      "Waiting for My Response",
      "Resolved",
      "Closed",
    ]) {
      expectStatCard(summary, title, "0");
    }

    const ticketsRegion = screen.getByRole("region", {
      name: "My Recent Tickets",
    });
    expect(within(ticketsRegion).getByText("No tickets yet")).toBeInTheDocument();
    expect(
      within(ticketsRegion).getByRole("link", {
        name: "Create your first ticket",
      }),
    ).toHaveAttribute("href", "/employee/create-ticket");
    expect(within(ticketsRegion).queryByRole("table")).not.toBeInTheDocument();

    const activity = screen.getByRole("region", { name: "Recent Activity" });
    expect(
      within(activity).getByText("No recent activity"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("region", { name: "Helpful Information" }),
    ).toBeInTheDocument();
  });

  it("shows a loading status before data resolves", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.getEmployeeDashboard.mockImplementation(async () => {
      await gate;
      return SUMMARY;
    });
    mocks.getMyDashboardTickets.mockImplementation(async () => {
      await gate;
      return TICKETS;
    });

    renderDashboard();

    expect(
      screen.getByRole("status", { name: "Loading dashboard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Welcome back, Ada Lovelace",
      }),
    ).toBeInTheDocument();

    await act(async () => {
      release();
    });

    await screen.findByRole("region", { name: "Ticket summary" });
    expect(
      screen.queryByRole("status", { name: "Loading dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("shows an error state and retries when requested", async () => {
    const user = userEvent.setup();
    mocks.getEmployeeDashboard.mockRejectedValueOnce(new Error("Network down"));

    renderDashboard();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your dashboard");
    expect(alert).toHaveTextContent("Network down");
    expect(
      screen.queryByRole("region", { name: "Ticket summary" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    const summary = await screen.findByRole("region", {
      name: "Ticket summary",
    });
    expect(within(summary).getByText("Total My Tickets")).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.getEmployeeDashboard).toHaveBeenCalledTimes(2),
    );
  });
});
