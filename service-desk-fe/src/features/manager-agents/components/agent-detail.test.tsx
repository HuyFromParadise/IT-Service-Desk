import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ManagerDashboardResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { AgentDetail } from "./agent-detail";

const mocks = vi.hoisted(() => ({
  getManagerDashboard: vi.fn(),
  getDepartmentTickets: vi.fn(),
  getDepartmentAgentRoster: vi.fn(),
}));

vi.mock("../api", () => ({
  getManagerDashboard: mocks.getManagerDashboard,
  getDepartmentTickets: mocks.getDepartmentTickets,
  getDepartmentAgentRoster: mocks.getDepartmentAgentRoster,
}));

const HOUR = 60 * 60 * 1000;
const NOW = Date.now();

function iso(offsetHours: number): string {
  return new Date(NOW + offsetHours * HOUR).toISOString();
}

const DASHBOARD: ManagerDashboardResponse = {
  departmentId: 7,
  departmentName: "IT Operations",
  departmentTickets: 5,
  openTickets: 3,
  unassignedTickets: 0,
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
    id: 13,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "INACTIVE",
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
    assignedToId: null,
    assignedToName: null,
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
    ticketNumber: "TKT-1001",
    title: "Laptop won't boot",
    priority: "HIGH",
    status: "NEW",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: iso(-2),
  }),
  ticket({
    id: 2,
    ticketNumber: "TKT-1002",
    title: "VPN disconnects",
    priority: "CRITICAL",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaDueAt: iso(-2),
    slaStatus: "BREACHED",
    createdAt: iso(-5),
  }),
  ticket({
    id: 3,
    ticketNumber: "TKT-1003",
    title: "Printer jam",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: iso(-30),
    resolvedAt: iso(-20),
    slaDueAt: iso(-10),
    slaStatus: "MET",
  }),
  ticket({
    id: 4,
    ticketNumber: "TKT-1004",
    title: "Mailbox full",
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
];

function renderDetail(agentId = 11) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AgentDetail agentId={agentId} />
    </QueryClientProvider>,
  );
}

function expectStatCard(region: HTMLElement, title: string, value: string) {
  const titleElement = within(region).getByText(title);
  const card = titleElement.closest('[data-slot="card"]');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(value)).toBeInTheDocument();
}

describe("AgentDetail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getManagerDashboard.mockResolvedValue(DASHBOARD);
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
  });

  it("shows a loading state", () => {
    mocks.getDepartmentAgentRoster.mockReturnValue(new Promise(() => {}));
    renderDetail();

    expect(
      screen.getByRole("status", { name: "Loading agent details" }),
    ).toBeInTheDocument();
  });

  it("renders personal info, workload, performance, SLA compliance and ticket lists", async () => {
    renderDetail();

    expect(
      await screen.findByText("Personal Information"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Grace Hopper" }),
    ).toBeInTheDocument();

    const personal = screen
      .getByText("Personal Information")
      .closest('[data-slot="card"]') as HTMLElement;
    expect(within(personal).getByText("grace@company.com")).toBeInTheDocument();
    expect(within(personal).getAllByText("IT Operations").length).toBeGreaterThan(0);
    expect(within(personal).getByText("Active")).toBeInTheDocument();
    expect(within(personal).getByText("—")).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /View Assigned Tickets/ }),
    ).toHaveAttribute("href", "/manager/tickets?assignedToId=11");
    expect(
      screen.getByRole("link", { name: /View Agent Performance/ }),
    ).toHaveAttribute("href", "/manager/workload?agentId=11");
    expect(
      screen.getByRole("link", { name: /Assign Ticket/ }),
    ).toHaveAttribute("href", "/manager/assignments");
    expect(screen.getByRole("link", { name: /Back to agents/ })).toHaveAttribute(
      "href",
      "/manager/agents",
    );

    const performance = screen.getByRole("region", {
      name: "Agent performance",
    });
    expectStatCard(performance, "Assigned Tickets", "2");
    expectStatCard(performance, "In Progress", "1");
    expectStatCard(performance, "Resolved", "1");
    expectStatCard(performance, "Overdue", "1");
    expectStatCard(performance, "Avg Resolution Time", "10h");
    expectStatCard(performance, "SLA Compliance", "67%");

    const slaCard = screen
      .getByText("SLA Compliance Overview")
      .closest('[data-slot="card"]') as HTMLElement;
    expect(
      within(slaCard).getByText("Met 2 of 3 tracked tickets (67%)"),
    ).toBeInTheDocument();

    const activeCard = screen
      .getByText("Current Assigned Tickets")
      .closest('[data-slot="card"]') as HTMLElement;
    const activeTable = within(activeCard).getByRole("table");
    expect(within(activeTable).getByText("TKT-1001")).toBeInTheDocument();
    expect(within(activeTable).getByText("TKT-1002")).toBeInTheDocument();
    expect(
      within(activeTable).getByRole("link", { name: "TKT-1001" }),
    ).toHaveAttribute("href", "/manager/tickets?ticket=1");

    const resolvedCard = screen
      .getByText("Recently Resolved Tickets")
      .closest('[data-slot="card"]') as HTMLElement;
    const resolvedTable = within(resolvedCard).getByRole("table");
    expect(within(resolvedTable).getByText("TKT-1003")).toBeInTheDocument();

    const workloadCard = screen
      .getByText("Active Workload")
      .closest('[data-slot="card"]') as HTMLElement;
    expect(within(workloadCard).getByText("2 active tickets")).toBeInTheDocument();
  });

  it("renders empty states for an agent with no tickets", async () => {
    renderDetail(13);

    expect(
      await screen.findByRole("region", { name: "Agent performance" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Ada Lovelace" }),
    ).toBeInTheDocument();

    const performance = screen.getByRole("region", {
      name: "Agent performance",
    });
    expectStatCard(performance, "Assigned Tickets", "0");
    expectStatCard(performance, "Avg Resolution Time", "—");
    expectStatCard(performance, "SLA Compliance", "—");

    expect(
      screen.getByText("No active assigned tickets"),
    ).toBeInTheDocument();
    expect(screen.getByText("No resolved tickets yet")).toBeInTheDocument();
    expect(screen.getByText("No SLA-tracked tickets yet")).toBeInTheDocument();
  });

  it("shows not found for agents outside the manager's department roster", async () => {
    renderDetail(99);

    expect(await screen.findByText("Agent not found")).toBeInTheDocument();
    expect(
      screen.getByText("This agent is not part of your department."),
    ).toBeInTheDocument();
  });

  it("shows an error state with retry", async () => {
    mocks.getDepartmentTickets.mockRejectedValue(new Error("Tickets failed"));
    renderDetail();

    expect(
      await screen.findByText("Could not load agent details"),
    ).toBeInTheDocument();
    expect(screen.getByText("Tickets failed")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
