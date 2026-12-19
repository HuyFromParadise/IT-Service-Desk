import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ManagerDashboardResponse,
  SlaComplianceDto,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { ManagerSlaOverview } from "./manager-sla-overview";

const mocks = vi.hoisted(() => ({
  getManagerDashboard: vi.fn(),
  getDepartmentTickets: vi.fn(),
  getDepartmentAgentRoster: vi.fn(),
  assignDepartmentTicket: vi.fn(),
  getSlaComplianceReport: vi.fn(),
}));

vi.mock("@/features/manager-dashboard/api", () => ({
  getManagerDashboard: mocks.getManagerDashboard,
  getDepartmentTickets: mocks.getDepartmentTickets,
  getDepartmentAgentRoster: mocks.getDepartmentAgentRoster,
  assignDepartmentTicket: mocks.assignDepartmentTicket,
}));

vi.mock("@/features/manager-reports/api", () => ({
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
  openTickets: 3,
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

const COMPLIANCE: SlaComplianceDto = {
  totalTrackedTickets: 6,
  responseMetCount: 2,
  responseBreachedCount: 2,
  responseComplianceRate: 50,
  resolutionMetCount: 4,
  resolutionBreachedCount: 1,
  resolutionComplianceRate: 80,
};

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
  ticket({ id: 1, priority: "HIGH", status: "NEW", slaDueAt: iso(10) }),
  ticket({
    id: 2,
    priority: "CRITICAL",
    status: "IN_PROGRESS",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    slaDueAt: iso(1),
    slaStatus: "AT_RISK",
  }),
  ticket({
    id: 3,
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    slaDueAt: iso(-2),
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 4,
    priority: "HIGH",
    status: "RESOLVED",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    slaDueAt: iso(-10),
    resolvedAt: iso(-20),
    slaStatus: "MET",
  }),
  ticket({
    id: 5,
    priority: "LOW",
    status: "CANCELLED",
    assignedToId: null,
    assignedToName: null,
    slaDueAt: iso(5),
  }),
  ticket({
    id: 6,
    priority: "LOW",
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: null,
    assignedToName: null,
    slaDueAt: iso(12),
  }),
];

function renderSla(mode?: "breached") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ManagerSlaOverview mode={mode} />
    </QueryClientProvider>,
  );
}

function expectStatCard(region: HTMLElement, title: string, value: string) {
  const titleElement = within(region).getByText(title);
  const card = titleElement.closest('[data-slot="card"]');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(value)).toBeInTheDocument();
}

function bodyRows(table: HTMLElement): HTMLElement[] {
  return within(table).getAllByRole("row").slice(1);
}

describe("ManagerSlaOverview", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getManagerDashboard.mockResolvedValue(DASHBOARD);
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
    mocks.getSlaComplianceReport.mockResolvedValue(COMPLIANCE);
  });

  it("shows a loading state", () => {
    mocks.getManagerDashboard.mockReturnValue(new Promise(() => {}));
    renderSla();

    expect(
      screen.getByRole("status", { name: "Loading SLA monitoring" }),
    ).toBeInTheDocument();
  });

  it("renders SLA summary cards and a breached-first ticket table", async () => {
    renderSla();

    const summary = await screen.findByRole("region", { name: "SLA summary" });
    expectStatCard(summary, "SLA On Track", "2");
    expectStatCard(summary, "SLA At Risk", "1");
    expectStatCard(summary, "SLA Breached", "1");
    expectStatCard(summary, "Response SLA Breaches", "2");
    expectStatCard(summary, "Resolution SLA Breaches", "1");

    const table = screen.getByRole("table", { name: "SLA tickets" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "Ticket Number",
      "Subject",
      "Priority",
      "Assigned Agent",
      "Response Deadline",
      "Resolution Deadline",
      "Time Remaining",
      "SLA Status",
      "Actions",
    ]);

    const rows = bodyRows(table);
    expect(
      rows.map(
        (row) => within(row).getAllByRole("cell")[0].textContent,
      ),
    ).toEqual(["TKT-3", "TKT-2", "TKT-1", "TKT-6", "TKT-4", "TKT-5"]);

    const breachedRow = rows[0];
    const cells = within(breachedRow).getAllByRole("cell");
    expect(cells[3]).toHaveTextContent("Grace Hopper");
    expect(cells[4]).toHaveTextContent("—");
    expect(cells[7]).toHaveTextContent("Breached");
  });

  it("filters by priority, agent, SLA status and deadline range", async () => {
    renderSla();
    await screen.findByRole("table", { name: "SLA tickets" });

    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "CRITICAL" },
    });
    let table = screen.getByRole("table", { name: "SLA tickets" });
    expect(bodyRows(table)).toHaveLength(1);
    expect(within(table).getByText("TKT-2")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Agent"), {
      target: { value: "11" },
    });
    table = screen.getByRole("table", { name: "SLA tickets" });
    expect(
      bodyRows(table).map(
        (row) => within(row).getAllByRole("cell")[0].textContent,
      ),
    ).toEqual(["TKT-3", "TKT-1"]);

    fireEvent.change(screen.getByLabelText("Agent"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("SLA Status"), {
      target: { value: "AT_RISK" },
    });
    table = screen.getByRole("table", { name: "SLA tickets" });
    expect(bodyRows(table)).toHaveLength(1);
    expect(within(table).getByText("TKT-2")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("SLA Status"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Deadline from"), {
      target: { value: "2099-01-01" },
    });
    fireEvent.change(screen.getByLabelText("Deadline to"), {
      target: { value: "2099-01-02" },
    });
    expect(
      screen.getByText("No tickets match these SLA filters"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(
      screen.getByRole("table", { name: "SLA tickets" }),
    ).toBeInTheDocument();
  });

  it("supports view, reassign and notify agent actions", async () => {
    renderSla();
    const table = await screen.findByRole("table", { name: "SLA tickets" });

    const viewLink = within(table).getByRole("link", {
      name: "View ticket TKT-1",
    });
    expect(viewLink).toHaveAttribute("href", "/manager/tickets?ticket=1");

    const notify = within(table).getByRole("link", {
      name: "Notify agent Grace Hopper about TKT-1",
    });
    expect(notify.getAttribute("href")).toContain("mailto:grace@company.com");

    const unassignedRow = bodyRows(table).find((row) =>
      within(row).queryByText("TKT-6"),
    );
    expect(
      within(unassignedRow as HTMLElement).getByRole("button", {
        name: "Notify agent for TKT-6",
      }),
    ).toBeDisabled();

    fireEvent.click(
      within(table).getByRole("button", { name: "Reassign ticket TKT-1" }),
    );
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Reassign TKT-1")).toBeInTheDocument();
  });

  it("renders a breached drill-down without the status selector", async () => {
    renderSla("breached");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Breached Tickets" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("SLA Status")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
    let table = await screen.findByRole("table", { name: "SLA tickets" });
    expect(bodyRows(table)).toHaveLength(1);
    expect(within(table).getByText("TKT-3")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "HIGH" },
    });
    expect(
      screen.getByText("No tickets match these SLA filters"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
    table = screen.getByRole("table", { name: "SLA tickets" });
    expect(bodyRows(table)).toHaveLength(1);
    expect(within(table).getByText("TKT-3")).toBeInTheDocument();
  });

  it("shows an empty state when the manager has no department", async () => {
    mocks.getManagerDashboard.mockResolvedValue({
      ...DASHBOARD,
      departmentId: null,
      departmentName: null,
    });
    renderSla();

    expect(
      await screen.findByText("No department assigned"),
    ).toBeInTheDocument();
  });

  it("invalidates report snapshots after reassigning a ticket", async () => {
    const updated: TicketResponse = {
      ...TICKETS[0],
      assignedToId: 12,
      assignedToName: "Alan Turing",
    };
    mocks.assignDepartmentTicket.mockResolvedValue(updated);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(["reports", "agent-performance", 7], []);
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    render(
      <QueryClientProvider client={client}>
        <ManagerSlaOverview />
      </QueryClientProvider>,
    );

    const table = await screen.findByRole("table", { name: "SLA tickets" });
    fireEvent.click(
      within(table).getByRole("button", { name: "Reassign ticket TKT-1" }),
    );
    await screen.findByRole("dialog");
    fireEvent.click(
      screen.getByRole("radio", { name: "Select Alan Turing" }),
    );
    fireEvent.change(screen.getByLabelText("Assignment Note"), {
      target: { value: "Rebalancing workload" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reassign Agent" }));

    await waitFor(() => {
      expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
        1,
        12,
        "Rebalancing workload",
      );
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["reports"] });
    });
  });

  it("shows an error state and retries successfully", async () => {
    mocks.getDepartmentTickets.mockRejectedValue(new Error("Backend down"));
    renderSla();

    expect(
      await screen.findByText("Could not load SLA monitoring"),
    ).toBeInTheDocument();
    expect(screen.getByText("Backend down")).toBeInTheDocument();

    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("table", { name: "SLA tickets" }),
    ).toBeInTheDocument();
  });

  it("exports the filtered SLA rows and active filters as CSV", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:sla");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      renderSla();
      await screen.findByRole("table", { name: "SLA tickets" });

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
      expect(text).toContain("Priority,High");
      expect(text).toContain("TKT-1");
      expect(text).not.toContain("TKT-2");
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:sla");
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy.mockRestore();
    }
  });
});
