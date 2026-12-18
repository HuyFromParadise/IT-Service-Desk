import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import { formatLongDate } from "@/lib/format";
import type {
  NotificationResponse,
  TicketResponse,
  UserResponse,
} from "@/types/api";
import { AgentDashboard } from "./agent-dashboard";

const mocks = vi.hoisted(() => ({
  getAgentDashboard: vi.fn(),
  getAssignedDashboardTickets: vi.fn(),
  getNotifications: vi.fn(),
}));

vi.mock("../api", () => ({
  getAgentDashboard: mocks.getAgentDashboard,
  getAssignedDashboardTickets: mocks.getAssignedDashboardTickets,
}));

vi.mock("@/features/notifications/api", () => ({
  getNotifications: mocks.getNotifications,
}));

vi.mock("recharts", async () => {
  const React = await import("react");
  const stub = (name: string) => {
    const Component = ({ children }: { children?: React.ReactNode }) =>
      React.createElement("div", { "data-chart": name }, children);
    Component.displayName = name;
    return Component;
  };
  return {
    ResponsiveContainer: stub("ResponsiveContainer"),
    BarChart: stub("BarChart"),
    Bar: stub("Bar"),
    XAxis: stub("XAxis"),
    YAxis: stub("YAxis"),
    CartesianGrid: stub("CartesianGrid"),
    Tooltip: stub("Tooltip"),
    Legend: stub("Legend"),
    PieChart: stub("PieChart"),
    Pie: stub("Pie"),
    Cell: stub("Cell"),
    LineChart: stub("LineChart"),
    Line: stub("Line"),
  };
});

const AGENT: UserResponse = {
  id: 11,
  fullName: "Grace Hopper",
  email: "grace@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_AGENT"],
};

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Assigned ticket ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, { status: "NEW", priority: "HIGH" }),
  ticket(2, {
    status: "IN_PROGRESS",
    priority: "CRITICAL",
    // 30s buffer absorbs fake-timer drift while keeping the floor at 3h 20m.
    slaDueAt: "2026-12-18T15:20:30.000Z",
    slaStatus: "ON_TRACK",
  }),
  ticket(3, {
    status: "WAITING_FOR_EMPLOYEE",
    slaDueAt: "2026-12-18T10:54:30.000Z",
    slaStatus: "BREACHED",
  }),
  ticket(4, { status: "REOPENED" }),
  ticket(5, {
    status: "RESOLVED",
    priority: "LOW",
    resolvedAt: "2026-12-18T06:00:00.000Z",
    closedAt: null,
  }),
  ticket(6, { status: "CLOSED", priority: "LOW", closedAt: "2026-12-16T09:00:00.000Z" }),
];

const REPLIES: NotificationResponse[] = [
  {
    id: 31,
    userId: 11,
    ticketId: 7,
    ticketNumber: "SD-1007",
    title: "New Comment: SD-1007",
    message: 'Ada commented on "Printer jam"',
    type: "COMMENT_ADDED",
    isRead: false,
    createdAt: "2026-12-18T11:00:00.000Z",
  },
  {
    id: 32,
    userId: 11,
    ticketId: 8,
    ticketNumber: "SD-1008",
    title: "New Comment: SD-1008",
    message: "Already seen",
    type: "COMMENT_ADDED",
    isRead: true,
    createdAt: "2026-12-18T10:00:00.000Z",
  },
];

const SUMMARY = {
  assignedTickets: 5,
  inProgressTickets: 2,
  resolvedTickets: 9,
  overdueAssignedTickets: 1,
};

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AgentDashboard />
    </QueryClientProvider>,
  );
}

function cardFor(title: string, root: HTMLElement): HTMLElement {
  const heading = within(root).getByText(title);
  const card = heading.closest('[data-slot="card"]');
  if (!card) throw new Error(`Card not found for ${title}`);
  return card as HTMLElement;
}

describe("AgentDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-18T12:00:00.000Z"));
    useAuthStore.setState({
      user: AGENT,
      activeRole: "AGENT",
      hydrated: true,
    });
    mocks.getAgentDashboard.mockResolvedValue(SUMMARY);
    mocks.getAssignedDashboardTickets.mockResolvedValue(TICKETS);
    mocks.getNotifications.mockResolvedValue({
      content: REPLIES,
      totalElements: REPLIES.length,
      totalPages: 1,
      number: 0,
      size: 20,
      first: true,
      last: true,
      numberOfElements: REPLIES.length,
      empty: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a loading state while dashboard data is pending", () => {
    mocks.getAgentDashboard.mockReturnValue(new Promise(() => {}));
    renderDashboard();

    expect(
      screen.getByRole("status", { name: "Loading dashboard" }),
    ).toBeInTheDocument();
  });

  it("greets the agent with the current date and a refresh action", () => {
    renderDashboard();

    expect(
      screen.getByRole("heading", { level: 1, name: "Welcome back, Grace Hopper" }),
    ).toBeInTheDocument();
    expect(screen.getByText(formatLongDate(new Date()))).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Refresh dashboard" }),
    ).toBeInTheDocument();
  });

  it("shows the six workload summary cards with derived counts", async () => {
    renderDashboard();
    const summary = await screen.findByRole("region", {
      name: "Workload summary",
    });

    expect(cardFor("My Assigned Tickets", summary)).toHaveTextContent("5");
    expect(cardFor("New Assigned Tickets", summary)).toHaveTextContent("1");
    expect(cardFor("In Progress", summary)).toHaveTextContent("2");
    expect(cardFor("Waiting for Employee", summary)).toHaveTextContent("1");
    expect(cardFor("Resolved Today", summary)).toHaveTextContent("1");
    expect(cardFor("Overdue Tickets", summary)).toHaveTextContent("1");
  });

  it("renders the three charts with accessible table fallbacks", async () => {
    renderDashboard();

    const statusRegion = await screen.findByRole("region", {
      name: "My Tickets by Status",
    });
    const statusTable = within(statusRegion).getByRole("table", {
      name: "My Tickets by Status data",
    });
    expect(within(statusTable).getByText("In Progress")).toBeInTheDocument();
    expect(
      within(statusRegion).getByRole("img", {
        name: "Bar chart of my tickets by status",
      }),
    ).toBeInTheDocument();

    const priorityRegion = screen.getByRole("region", {
      name: "My Tickets by Priority",
    });
    expect(
      within(priorityRegion).getByRole("table", {
        name: "My Tickets by Priority data",
      }),
    ).toBeInTheDocument();
    expect(within(priorityRegion).getByText("Critical")).toBeInTheDocument();

    const trendRegion = screen.getByRole("region", {
      name: "Weekly Resolution Trend",
    });
    const trendTable = within(trendRegion).getByRole("table", {
      name: "Weekly Resolution Trend data",
    });
    expect(within(trendTable).getAllByRole("row")).toHaveLength(8);
    expect(within(trendTable).getByText("Dec 18")).toBeInTheDocument();
  });

  it("lists pending tasks ordered by SLA urgency with time remaining", async () => {
    renderDashboard();
    const table = await screen.findByRole("table", { name: "Pending tasks" });

    const numbers = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");
    expect(numbers).toEqual([
      "SD-1003",
      "SD-1002",
      "SD-1001",
      "SD-1004",
    ]);

    expect(within(table).getByText("3h 20m left")).toBeInTheDocument();
    expect(within(table).getByText("Overdue by 1h 5m")).toBeInTheDocument();
    expect(
      within(table).getByRole("link", { name: "View ticket SD-1002" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=2");
  });

  it("shows important alerts with ticket links, hidden when empty", async () => {
    const { unmount } = renderDashboard();
    const alerts = await screen.findByRole("region", {
      name: "Important Alerts",
    });

    expect(
      within(alerts).getByRole("link", { name: "Critical priority — SD-1002" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=2");
    expect(
      within(alerts).getByText("SLA breached — SD-1003"),
    ).toBeInTheDocument();
    expect(
      within(alerts).getByRole("link", { name: "Reopened — SD-1004" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=4");
    expect(
      within(alerts).getByRole("link", { name: "New Comment: SD-1007" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=7");
    unmount();

    mocks.getAssignedDashboardTickets.mockResolvedValue([]);
    mocks.getNotifications.mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 20,
      first: true,
      last: true,
      numberOfElements: 0,
      empty: true,
    });
    renderDashboard();
    await screen.findByText("No pending tasks");
    expect(
      screen.queryByRole("region", { name: "Important Alerts" }),
    ).not.toBeInTheDocument();
  });

  it("offers quick actions to tickets, critical tickets and notifications", async () => {
    renderDashboard();
    const actions = await screen.findByRole("region", {
      name: "Quick Actions",
    });

    expect(
      within(actions).getByRole("link", { name: "View My Tickets" }),
    ).toHaveAttribute("href", "/agent/my-tickets");
    expect(
      within(actions).getByRole("link", { name: "Open Critical Tickets" }),
    ).toHaveAttribute("href", "/agent/my-tickets?priority=CRITICAL");
    expect(
      within(actions).getByRole("link", { name: "View Notifications" }),
    ).toHaveAttribute("href", "/notifications");
  });

  it("shows an error state and retries the dashboard", async () => {
    mocks.getAgentDashboard
      .mockRejectedValueOnce(new Error("Dashboard down"))
      .mockResolvedValue(SUMMARY);
    renderDashboard();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your dashboard");
    expect(alert).toHaveTextContent("Dashboard down");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await screen.findByRole("region", { name: "Workload summary" });
    expect(mocks.getAgentDashboard).toHaveBeenCalledTimes(2);
  });

  it("refreshes all dashboard queries from the header action", async () => {
    renderDashboard();
    await screen.findByRole("region", { name: "Workload summary" });

    fireEvent.click(screen.getByRole("button", { name: "Refresh dashboard" }));

    await vi.waitFor(() =>
      expect(mocks.getAgentDashboard).toHaveBeenCalledTimes(2),
    );
    expect(mocks.getAssignedDashboardTickets).toHaveBeenCalledTimes(2);
  });

  it("keeps rendering when the replies query fails, without reply alerts", async () => {
    mocks.getNotifications.mockRejectedValue(new Error("Notifications down"));
    renderDashboard();

    const table = await screen.findByRole("table", { name: "Pending tasks" });
    expect(within(table).getByText("SD-1002")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "New Comment: SD-1007" }),
    ).not.toBeInTheDocument();
  });

  it("shows an empty pending state when no active tickets are assigned", async () => {
    mocks.getAssignedDashboardTickets.mockResolvedValue([
      TICKETS[4],
      TICKETS[5],
    ]);
    renderDashboard();

    expect(await screen.findByText("No pending tasks")).toBeInTheDocument();
    expect(
      screen.queryByRole("table", { name: "Pending tasks" }),
    ).not.toBeInTheDocument();
  });
});
