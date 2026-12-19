import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AgentPerformanceDto,
  ManagerDashboardResponse,
  SlaComplianceDto,
  StatusCountDto,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { ManagerReports } from "./manager-reports";

const mocks = vi.hoisted(() => ({
  getManagerDashboard: vi.fn(),
  getDepartmentTickets: vi.fn(),
  getDepartmentAgentRoster: vi.fn(),
  getTicketsByStatusReport: vi.fn(),
  getAgentPerformanceReport: vi.fn(),
  getSlaComplianceReport: vi.fn(),
}));

vi.mock("@/features/manager-dashboard/api", () => ({
  getManagerDashboard: mocks.getManagerDashboard,
  getDepartmentTickets: mocks.getDepartmentTickets,
  getDepartmentAgentRoster: mocks.getDepartmentAgentRoster,
}));

vi.mock("@/features/manager-reports/api", () => ({
  getTicketsByStatusReport: mocks.getTicketsByStatusReport,
  getAgentPerformanceReport: mocks.getAgentPerformanceReport,
  getSlaComplianceReport: mocks.getSlaComplianceReport,
}));

const HOUR = 60 * 60 * 1000;
const BASE_NOW = Date.now();

function iso(offsetHours: number): string {
  return new Date(BASE_NOW + offsetHours * HOUR).toISOString();
}

const DASHBOARD: ManagerDashboardResponse = {
  departmentId: 7,
  departmentName: "IT Operations",
  departmentTickets: 6,
  openTickets: 4,
  unassignedTickets: 1,
  overdueTickets: 1,
  agentWorkload: [],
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

function ticket(
  overrides: Partial<TicketResponse> & Pick<TicketResponse, "id">,
): TicketResponse {
  return {
    ticketNumber: `TKT-${overrides.id}`,
    title: `Ticket ${overrides.id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: iso(10),
    slaStatus: "ON_TRACK",
    createdAt: iso(-24),
    updatedAt: iso(-24),
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket({
    id: 1,
    priority: "CRITICAL",
    status: "NEW",
    createdAt: iso(-2),
  }),
  ticket({
    id: 2,
    priority: "HIGH",
    status: "IN_PROGRESS",
    categoryId: 2,
    categoryName: "Hardware",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: iso(-20),
  }),
  ticket({
    id: 3,
    priority: "HIGH",
    status: "RESOLVED",
    createdAt: iso(-30),
    resolvedAt: iso(-20),
    slaDueAt: iso(-10),
    slaStatus: "MET",
  }),
  ticket({
    id: 4,
    priority: "LOW",
    status: "CLOSED",
    categoryId: 2,
    categoryName: "Hardware",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: iso(-50),
    resolvedAt: iso(-40),
    slaDueAt: iso(-45),
  }),
  ticket({
    id: 5,
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    assignedToId: 99,
    assignedToName: "Other Dept Agent",
    createdAt: iso(-120),
    slaDueAt: iso(-1),
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 6,
    priority: "LOW",
    status: "WAITING_FOR_EMPLOYEE",
    categoryId: null,
    categoryName: null,
    assignedToId: null,
    assignedToName: null,
    createdAt: iso(-144),
  }),
];

const STATUS_COUNTS: StatusCountDto[] = [
  { status: "NEW", count: 1 },
  { status: "IN_PROGRESS", count: 2 },
  { status: "WAITING_FOR_EMPLOYEE", count: 1 },
  { status: "RESOLVED", count: 1 },
  { status: "CLOSED", count: 1 },
];

const AGENT_PERFORMANCE: AgentPerformanceDto[] = [
  {
    agentId: 11,
    agentName: "Grace Hopper",
    agentEmail: "grace@company.com",
    activeTickets: 7,
    resolvedTickets: 8,
    overdueTickets: 2,
  },
];

const COMPLIANCE: SlaComplianceDto = {
  totalTrackedTickets: 9,
  responseMetCount: 5,
  responseBreachedCount: 4,
  responseComplianceRate: 55.56,
  resolutionMetCount: 6,
  resolutionBreachedCount: 3,
  resolutionComplianceRate: 66.67,
};

function renderReports() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ManagerReports />
    </QueryClientProvider>,
  );
}

function expectStatCard(region: HTMLElement, title: string, value: string) {
  const titleElement = within(region).getByText(title);
  const card = titleElement.closest('[data-slot="card"]');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(value)).toBeInTheDocument();
}

describe("ManagerReports", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getManagerDashboard.mockResolvedValue(DASHBOARD);
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
    mocks.getTicketsByStatusReport.mockResolvedValue(STATUS_COUNTS);
    mocks.getAgentPerformanceReport.mockResolvedValue(AGENT_PERFORMANCE);
    mocks.getSlaComplianceReport.mockResolvedValue(COMPLIANCE);
  });

  it("shows a loading state", () => {
    mocks.getManagerDashboard.mockReturnValue(new Promise(() => {}));
    renderReports();

    expect(
      screen.getByRole("status", { name: "Loading department reports" }),
    ).toBeInTheDocument();
  });

  it("renders the default ticket volume report with KPIs, chart, filters and table", async () => {
    renderReports();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Department Reports" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Ticket Volume Report",
      }),
    ).toBeInTheDocument();

    const kpis = screen.getByRole("region", { name: "Report KPIs" });
    expectStatCard(kpis, "Total Tickets", "6");
    expectStatCard(kpis, "Active Tickets", "4");
    expectStatCard(kpis, "Resolved Tickets", "2");
    expectStatCard(kpis, "Unassigned Active", "1");

    expect(
      screen.getByRole("img", { name: "Line chart of ticket volume over time" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Ticket volume by day" }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Report type")).toHaveValue("volume");
    expect(screen.getByLabelText("Start date")).toBeInTheDocument();
    expect(screen.getByLabelText("End date")).toBeInTheDocument();
    expect(screen.getByLabelText("Agent")).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toBeInTheDocument();
    expect(screen.getByLabelText("Priority")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Export CSV" }),
    ).toBeEnabled();
  });

  it("switches report types and uses report endpoint snapshots when unfiltered", async () => {
    renderReports();
    await screen.findByRole("heading", {
      level: 2,
      name: "Ticket Volume Report",
    });

    fireEvent.change(screen.getByLabelText("Report type"), {
      target: { value: "sla-compliance" },
    });
    expect(
      screen.getByRole("heading", { level: 2, name: "SLA Compliance Report" }),
    ).toBeInTheDocument();
    const slaKpis = screen.getByRole("region", { name: "Report KPIs" });
    expectStatCard(slaKpis, "Response Compliance", "55.56%");
    expectStatCard(slaKpis, "Resolution Compliance", "66.67%");
    expectStatCard(slaKpis, "Response SLA Breaches", "4");
    expectStatCard(slaKpis, "Resolution SLA Breaches", "3");
    expect(
      screen.getByRole("img", {
        name: "Bar chart of met versus breached SLA tickets",
      }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Report type"), {
      target: { value: "agent-performance" },
    });
    const table = screen.getByRole("table", {
      name: "Agent performance report",
    });
    const graceRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("Grace Hopper"));
    expect(
      within(graceRow as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["Grace Hopper", "7", "8", "2", "10h", "0"]);

    fireEvent.change(screen.getByLabelText("Report type"), {
      target: { value: "priority" },
    });
    expect(
      screen.getByRole("img", { name: "Pie chart of tickets by priority" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Ticket priority breakdown" }),
    ).toBeInTheDocument();
  });

  it("applies filters client-side and marks filtered reports", async () => {
    renderReports();
    await screen.findByRole("heading", {
      level: 2,
      name: "Ticket Volume Report",
    });

    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "HIGH" },
    });
    const kpis = screen.getByRole("region", { name: "Report KPIs" });
    expectStatCard(kpis, "Total Tickets", "2");
    expect(
      screen.getByText(/Filtered report derived from your department/),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Report type"), {
      target: { value: "sla-compliance" },
    });
    const slaKpis = screen.getByRole("region", { name: "Report KPIs" });
    expectStatCard(slaKpis, "Response Compliance", "—");
    expectStatCard(slaKpis, "Resolution Compliance", "100%");
    expectStatCard(slaKpis, "Response SLA Breaches", "—");
    expectStatCard(slaKpis, "Resolution SLA Breaches", "0");
    expect(
      screen.getByText(/Response SLA metrics are department-wide/),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Agent"), {
      target: { value: "12" },
    });
    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "LOW" },
    });
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("Report type"), {
      target: { value: "priority" },
    });
    const table = screen.getByRole("table", {
      name: "Ticket priority breakdown",
    });
    const lowRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("LOW"));
    expect(
      within(lowRow as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["LOW", "Low", "1", "100", "0", "1"]);

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(
      screen.queryByText(/Filtered report derived from your department/),
    ).not.toBeInTheDocument();
  });

  it("renders empty states for chart and table when a report has no rows", async () => {
    renderReports();
    await screen.findByRole("heading", {
      level: 2,
      name: "Ticket Volume Report",
    });

    fireEvent.change(screen.getByLabelText("Report type"), {
      target: { value: "resolution" },
    });
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2099-01-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2099-01-02" },
    });

    expect(
      screen.getByText("No chart data for this selection"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No rows for this report"),
    ).toBeInTheDocument();
  });

  it("shows an error state and retries successfully", async () => {
    mocks.getSlaComplianceReport.mockRejectedValue(
      new Error("Report backend down"),
    );
    renderReports();

    expect(
      await screen.findByText("Could not load department reports"),
    ).toBeInTheDocument();
    expect(screen.getByText("Report backend down")).toBeInTheDocument();

    mocks.getSlaComplianceReport.mockResolvedValue(COMPLIANCE);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "Ticket Volume Report",
      }),
    ).toBeInTheDocument();
  });

  it("shows a no-department empty state when the manager has no department", async () => {
    mocks.getManagerDashboard.mockResolvedValue({
      ...DASHBOARD,
      departmentId: null,
      departmentName: null,
    });
    renderReports();

    expect(
      await screen.findByText("No department assigned"),
    ).toBeInTheDocument();
  });

  it("exports the active report and filters as CSV", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:report");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      renderReports();
      await screen.findByRole("heading", {
        level: 2,
        name: "Ticket Volume Report",
      });

      fireEvent.change(screen.getByLabelText("Report type"), {
        target: { value: "priority" },
      });
      fireEvent.change(screen.getByLabelText("Priority"), {
        target: { value: "HIGH" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      const blob = createObjectURL.mock.calls[0][0] as Blob;
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(blob);
      });
      expect(text).toContain("Report,Ticket Priority Report");
      expect(text).toContain("Priority,High");
      expect(text).toContain("HIGH,High,2,100,1,1");
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:report");
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy.mockRestore();
    }
  });
});
