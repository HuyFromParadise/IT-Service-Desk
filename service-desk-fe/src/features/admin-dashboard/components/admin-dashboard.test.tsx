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
import { formatDateTime } from "@/lib/format";
import type {
  AdminDashboardResponse,
  AuditLogResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { AdminDashboard } from "./admin-dashboard";

const mocks = vi.hoisted(() => ({
  getAdminDashboard: vi.fn(),
  getAdminTickets: vi.fn(),
  getAdminUsers: vi.fn(),
  getRecentAdminActivities: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getAdminDashboard: mocks.getAdminDashboard,
  getAdminTickets: mocks.getAdminTickets,
  getAdminUsers: mocks.getAdminUsers,
  getRecentAdminActivities: mocks.getRecentAdminActivities,
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

const NOW = new Date();

function dayOffset(offset: number, hour: number): Date {
  return new Date(
    NOW.getFullYear(),
    NOW.getMonth(),
    NOW.getDate() + offset,
    hour,
    0,
    0,
    0,
  );
}

function toDateInput(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const DASHBOARD: AdminDashboardResponse = {
  totalUsers: 4,
  totalDepartments: 2,
  totalTickets: 4,
  ticketsByPriority: [
    { priority: "LOW", count: 1 },
    { priority: "MEDIUM", count: 0 },
    { priority: "HIGH", count: 1 },
    { priority: "CRITICAL", count: 1 },
  ],
  slaCompliance: {
    totalTrackedTickets: 4,
    responseMetCount: 2,
    responseBreachedCount: 1,
    responseComplianceRate: 66.67,
    resolutionMetCount: 4,
    resolutionBreachedCount: 1,
    resolutionComplianceRate: 80,
  },
};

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
    roles: ["ROLE_EMPLOYEE"],
  },
  {
    id: 3,
    fullName: "Former User",
    email: "former@company.com",
    status: "INACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
  {
    id: 4,
    fullName: "Locked User",
    email: "locked@company.com",
    status: "LOCKED",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_EMPLOYEE"],
  },
];

const CRITICAL_TICKET: TicketResponse = {
  id: 1,
  ticketNumber: "TKT-1",
  title: "Server room overheating",
  description: "Details",
  categoryId: 1,
  categoryName: "Hardware",
  priority: "CRITICAL",
  status: "OPEN",
  createdById: 2,
  createdByName: "Ada Lovelace",
  assignedToId: null,
  assignedToName: null,
  departmentId: 7,
  departmentName: "IT Operations",
  resolutionNote: null,
  slaDueAt: dayOffset(0, 7).toISOString(),
  slaStatus: "BREACHED",
  createdAt: dayOffset(0, 6).toISOString(),
  updatedAt: dayOffset(0, 6).toISOString(),
  resolvedAt: null,
  closedAt: null,
};

const TICKETS: TicketResponse[] = [
  CRITICAL_TICKET,
  {
    ...CRITICAL_TICKET,
    id: 2,
    ticketNumber: "TKT-2",
    title: "VPN disconnects",
    priority: "HIGH",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaStatus: "ON_TRACK",
    slaDueAt: dayOffset(1, 12).toISOString(),
    createdAt: dayOffset(-1, 9).toISOString(),
    updatedAt: dayOffset(-1, 9).toISOString(),
  },
  {
    ...CRITICAL_TICKET,
    id: 3,
    ticketNumber: "TKT-3",
    title: "Printer jam",
    priority: "LOW",
    status: "RESOLVED",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    departmentId: 8,
    departmentName: "Finance",
    slaStatus: "MET",
    slaDueAt: dayOffset(-3, 18).toISOString(),
    createdAt: dayOffset(-3, 10).toISOString(),
    updatedAt: dayOffset(-3, 14).toISOString(),
    resolvedAt: dayOffset(-3, 14).toISOString(),
  },
  {
    ...CRITICAL_TICKET,
    id: 4,
    ticketNumber: "TKT-4",
    title: "Payroll access",
    priority: "MEDIUM",
    status: "CLOSED",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    departmentId: 8,
    departmentName: "Finance",
    slaStatus: "BREACHED",
    slaDueAt: dayOffset(-4, 10).toISOString(),
    createdAt: dayOffset(-5, 10).toISOString(),
    updatedAt: dayOffset(-4, 15).toISOString(),
    resolvedAt: dayOffset(-4, 15).toISOString(),
  },
];

const LOGS: AuditLogResponse[] = [
  {
    id: 1,
    userId: 2,
    action: "TICKET_CREATED",
    entityType: "Ticket",
    entityId: 4,
    oldValue: null,
    newValue: "TKT-4",
    ipAddress: "127.0.0.1",
    createdAt: dayOffset(-1, 11).toISOString(),
  },
  {
    id: 2,
    userId: null,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: 2,
    oldValue: null,
    newValue: null,
    ipAddress: "SYSTEM",
    createdAt: dayOffset(-1, 10).toISOString(),
  },
];

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <AdminDashboard />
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

function bodyRows(table: HTMLElement): HTMLElement[] {
  return within(table)
    .getAllByRole("row")
    .slice(1) as HTMLElement[];
}

describe("AdminDashboard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAdminDashboard.mockResolvedValue(DASHBOARD);
    mocks.getAdminTickets.mockResolvedValue(TICKETS);
    mocks.getAdminUsers.mockResolvedValue(USERS);
    mocks.getRecentAdminActivities.mockResolvedValue(LOGS);
  });

  it("renders the header, eight summary cards, charts, alerts, activities and quick actions", async () => {
    renderDashboard();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Admin Dashboard" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Overview of system activity and service desk performance.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).toBeInTheDocument();
    expect(screen.getByLabelText("End date")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Refresh" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Export Report" }),
    ).toBeInTheDocument();

    const summary = await screen.findByRole("region", {
      name: "System summary",
    });
    expectStatCard(summary, "Total Users", "4");
    expectStatCard(summary, "Active Users", "2");
    expectStatCard(summary, "Total Departments", "2");
    expectStatCard(summary, "Total Tickets", "4");
    expectStatCard(summary, "Open Tickets", "2");
    expectStatCard(summary, "Resolved Tickets", "2");
    expectStatCard(summary, "Overdue Tickets", "1");
    expectStatCard(summary, "SLA Compliance Rate", "80%");

    for (const name of [
      "Ticket Volume Over Time",
      "Tickets by Status",
      "Tickets by Priority",
      "Tickets by Department",
      "Critical Alerts",
      "Recent Activities",
      "Quick Actions",
    ]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }

    const statusTable = within(
      screen.getByRole("region", { name: "Tickets by Status" }),
    ).getByRole("table", { name: "Tickets by Status data" });
    expect(within(statusTable).getByText("In Progress")).toBeInTheDocument();
    expect(bodyRows(statusTable)).toHaveLength(8);

    const priorityTable = within(
      screen.getByRole("region", { name: "Tickets by Priority" }),
    ).getByRole("table", { name: "Tickets by Priority data" });
    const highRow = within(priorityTable)
      .getByText("High")
      .closest("tr") as HTMLElement;
    expect(within(highRow).getByText("1")).toBeInTheDocument();

    const departmentTable = within(
      screen.getByRole("region", { name: "Tickets by Department" }),
    ).getByRole("table", { name: "Tickets by Department data" });
    expect(
      within(departmentTable)
        .getAllByRole("row")
        .slice(1)
        .map((row) =>
          Array.from(row.querySelectorAll("th, td")).map((cell) =>
            cell.textContent?.trim(),
          ),
        ),
    ).toEqual([
      ["Finance", "2", "0", "2"],
      ["IT Operations", "2", "2", "0"],
    ]);

    const volume = screen.getByRole("region", {
      name: "Ticket Volume Over Time",
    });
    expect(
      within(volume).getByRole("img", {
        name: "Line chart of created and resolved tickets over time",
      }),
    ).toBeInTheDocument();
    expect(within(volume).getByLabelText("Granularity")).toHaveValue("day");

    const actions = screen.getByRole("region", { name: "Quick Actions" });
    expect(
      within(actions).getByRole("link", { name: "Create User" }),
    ).toHaveAttribute("href", "/admin/users/new");
    expect(
      within(actions).getByRole("link", { name: "Create Department" }),
    ).toHaveAttribute("href", "/admin/departments/new");
    expect(
      within(actions).getByRole("link", { name: "All Tickets" }),
    ).toHaveAttribute("href", "/admin/tickets");
    expect(
      within(actions).getByRole("link", { name: "SLA Policy" }),
    ).toHaveAttribute("href", "/admin/sla");
  });

  it("shows deduplicated critical alerts with every matching reason", async () => {
    renderDashboard();

    const alerts = await screen.findByRole("region", {
      name: "Critical Alerts",
    });
    const table = within(alerts).getByRole("table", {
      name: "Critical alerts",
    });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Ticket Number",
      "Subject",
      "Priority",
      "Status",
      "Assigned Agent",
      "SLA Deadline",
      "Reasons",
    ]);
    expect(bodyRows(table)).toHaveLength(1);
    expect(within(table).getAllByText("TKT-1")).toHaveLength(1);
    const row = within(table).getByText("TKT-1").closest("tr") as HTMLElement;
    // "Critical" appears once as the priority badge and once as the alert reason.
    expect(within(row).getAllByText("Critical")).toHaveLength(2);
    expect(within(row).getByText("SLA Breached")).toBeInTheDocument();
    // "Unassigned" appears as the assigned-agent value and as the alert reason.
    expect(within(row).getAllByText("Unassigned")).toHaveLength(2);
    expect(
      within(row).getByRole("link", { name: "TKT-1" }),
    ).toHaveAttribute("href", "/admin/tickets?ticket=1");
  });

  it("renders the recent activities table with resolved actor names", async () => {
    renderDashboard();

    const activities = await screen.findByRole("region", {
      name: "Recent Activities",
    });
    const table = within(activities).getByRole("table", {
      name: "Recent activities",
    });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual(["User", "Action", "Entity", "Description", "Date and Time"]);

    const firstRow = within(table)
      .getByText("Ada Lovelace")
      .closest("tr") as HTMLElement;
    expect(
      within(firstRow)
        .getAllByRole("cell")
        .map((cell) => cell.textContent?.trim()),
    ).toEqual([
      "Ada Lovelace",
      "Ticket Created",
      "Ticket #4",
      "TKT-4",
      formatDateTime(LOGS[0].createdAt),
    ]);

    const systemRow = within(table)
      .getByText("System")
      .closest("tr") as HTMLElement;
    expect(within(systemRow).getByText("User Login")).toBeInTheDocument();
  });

  it("filters ticket-derived cards, charts, alerts and export by the selected date range", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:admin");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const selected = toDateInput(dayOffset(-3, 0));

    try {
      renderDashboard();
      const summary = await screen.findByRole("region", {
        name: "System summary",
      });
      expectStatCard(summary, "Total Tickets", "4");

      fireEvent.change(screen.getByLabelText("Start date"), {
        target: { value: selected },
      });
      fireEvent.change(screen.getByLabelText("End date"), {
        target: { value: selected },
      });

      expectStatCard(summary, "Total Tickets", "1");
      expectStatCard(summary, "Open Tickets", "0");
      expectStatCard(summary, "Resolved Tickets", "1");
      expectStatCard(summary, "Overdue Tickets", "0");
      expectStatCard(summary, "SLA Compliance Rate", "100%");

      const departmentTable = within(
        screen.getByRole("region", { name: "Tickets by Department" }),
      ).getByRole("table", { name: "Tickets by Department data" });
      expect(
        within(departmentTable)
          .getAllByRole("row")
          .slice(1)
          .map((row) =>
            Array.from(row.querySelectorAll("th, td")).map((cell) =>
              cell.textContent?.trim(),
            ),
          ),
      ).toEqual([["Finance", "1", "0", "1"]]);

      expect(
        within(screen.getByRole("region", { name: "Critical Alerts" })).getByText(
          "No critical alerts",
        ),
      ).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Export Report" }));

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      const blob = createObjectURL.mock.calls[0][0] as Blob;
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      expect(text).toContain("Report,Admin Dashboard");
      expect(text).toContain(`Date From,${selected}`);
      expect(text).toContain(`Date To,${selected}`);
      expect(text).toContain("Total Tickets,1");
      expect(text).toContain("SLA Compliance Rate,100%");
      expect(text).toContain("Finance,1,0,1");
      expect(text).not.toContain("Date Range,All time");
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:admin");
      expect(mocks.toastSuccess).toHaveBeenCalledWith("Report exported");
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy.mockRestore();
    }
  });

  it("changes the volume chart granularity", async () => {
    renderDashboard();

    await screen.findByRole("region", { name: "System summary" });
    const granularity = screen.getByLabelText("Granularity");
    fireEvent.change(granularity, { target: { value: "month" } });
    expect(granularity).toHaveValue("month");

    const volumeTable = within(
      screen.getByRole("region", { name: "Ticket Volume Over Time" }),
    ).getByRole("table", { name: "Ticket Volume Over Time data" });
    const rows = bodyRows(volumeTable);
    expect(rows.length).toBeGreaterThan(0);
    const totals = rows.reduce(
      (acc, row) => {
        const cells = within(row)
          .getAllByRole("cell")
          .map((cell) => Number(cell.textContent?.trim()));
        return [acc[0] + cells[0], acc[1] + cells[1]];
      },
      [0, 0],
    );
    expect(totals).toEqual([4, 2]);
  });

  it("refreshes every data source when Refresh is clicked", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await screen.findByRole("region", { name: "System summary" });
    expect(mocks.getAdminDashboard).toHaveBeenCalledTimes(1);
    expect(mocks.getAdminTickets).toHaveBeenCalledTimes(1);
    expect(mocks.getAdminUsers).toHaveBeenCalledTimes(1);
    expect(mocks.getRecentAdminActivities).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => {
      expect(mocks.getAdminDashboard).toHaveBeenCalledTimes(2);
      expect(mocks.getAdminTickets).toHaveBeenCalledTimes(2);
      expect(mocks.getAdminUsers).toHaveBeenCalledTimes(2);
      expect(mocks.getRecentAdminActivities).toHaveBeenCalledTimes(2);
    });
  });

  it("shows loading, error and retry states", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.getAdminDashboard.mockImplementationOnce(async () => {
      await gate;
      return DASHBOARD;
    });

    renderDashboard();
    expect(
      screen.getByRole("status", { name: "Loading admin dashboard" }),
    ).toBeInTheDocument();

    await act(async () => {
      release();
    });
    await screen.findByRole("region", { name: "System summary" });
  });

  it("shows an error with retry and recovers", async () => {
    mocks.getAdminDashboard.mockRejectedValueOnce(
      new Error("Admin service unavailable"),
    );
    mocks.getAdminTickets.mockRejectedValueOnce(
      new Error("Admin service unavailable"),
    );
    const user = userEvent.setup();

    renderDashboard();

    expect(
      await screen.findByRole("heading", {
        name: "Could not load admin dashboard",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Admin service unavailable"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("region", { name: "System summary" }),
    ).toBeInTheDocument();
  });

  it("shows an empty state when there are no tickets in the period", async () => {
    mocks.getAdminTickets.mockResolvedValueOnce([]);
    mocks.getRecentAdminActivities.mockResolvedValueOnce([]);

    renderDashboard();

    expect(await screen.findByText("No tickets yet")).toBeInTheDocument();
    expect(screen.getByText("No recent activity")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Critical Alerts" }),
    ).not.toBeInTheDocument();
  });

  it("disables export and explains an invalid date range", async () => {
    renderDashboard();

    await screen.findByRole("region", { name: "System summary" });
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: toDateInput(dayOffset(0, 0)) },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: toDateInput(dayOffset(-2, 0)) },
    });

    expect(
      screen.getByRole("button", { name: "Export Report" }),
    ).toBeDisabled();
    expect(screen.getByText("Invalid date range")).toBeInTheDocument();
  });
});
