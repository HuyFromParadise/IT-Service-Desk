import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ManagerDashboardResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { ManagerWorkload } from "./manager-workload";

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

const nav = vi.hoisted(() => ({ search: "" }));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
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
    id: 12,
    fullName: "Alan Turing",
    email: "alan@company.com",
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
    priority: "HIGH",
    status: "NEW",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
  ticket({
    id: 2,
    priority: "CRITICAL",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaDueAt: iso(-2),
    slaStatus: "BREACHED",
  }),
  ticket({
    id: 3,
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
    priority: "LOW",
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket({
    id: 5,
    status: "IN_PROGRESS",
    assignedToId: 99,
    assignedToName: "Other Dept Agent",
  }),
];

function renderWorkload() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ManagerWorkload />
    </QueryClientProvider>,
  );
}

describe("ManagerWorkload", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    nav.search = "";
    mocks.getManagerDashboard.mockResolvedValue(DASHBOARD);
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
  });

  it("shows a loading state", () => {
    mocks.getManagerDashboard.mockReturnValue(new Promise(() => {}));
    mocks.getDepartmentTickets.mockReturnValue(new Promise(() => {}));
    renderWorkload();

    expect(
      screen.getByRole("status", { name: "Loading agent workload" }),
    ).toBeInTheDocument();
  });

  it("renders workload chart, filters and comparison table for roster agents only", async () => {
    renderWorkload();

    expect(
      await screen.findByRole("img", {
        name: "Stacked bar chart of active tickets by priority per agent",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Agent Workload" }),
    ).toBeInTheDocument();

    const table = screen.getByRole("table");
    const headers = within(table)
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    expect(headers).toEqual([
      "Agent",
      "Active Tickets",
      "New",
      "In Progress",
      "Waiting for Employee",
      "Overdue",
      "Resolved",
      "Avg Resolution Time",
    ]);

    const graceRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("Grace Hopper"));
    expect(
      within(graceRow as HTMLElement)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual([
      "GHGrace Hopper",
      "2",
      "1",
      "1",
      "0",
      "1",
      "1",
      "10h",
    ]);

    const adaRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("Ada Lovelace"));
    expect(adaRow).toBeDefined();
    expect(within(table).queryByText("Other Dept Agent")).not.toBeInTheDocument();
  });

  it("switches the stacked chart grouping between priority and status", async () => {
    renderWorkload();
    await screen.findByRole("button", { name: "By Status" });

    fireEvent.click(screen.getByRole("button", { name: "By Status" }));
    expect(
      screen.getByRole("img", {
        name: "Stacked bar chart of active tickets by status per agent",
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "By Priority" }));
    expect(
      screen.getByRole("img", {
        name: "Stacked bar chart of active tickets by priority per agent",
      }),
    ).toBeInTheDocument();
  });

  it("filters by agent and renders an empty state for a zero-ticket agent", async () => {
    renderWorkload();
    await screen.findByRole("table");

    fireEvent.change(screen.getByLabelText("Agent"), {
      target: { value: "13" },
    });

    expect(
      screen.getByText("No active workload for Ada Lovelace"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("img", {
        name: "Stacked bar chart of active tickets by priority per agent",
      }),
    ).not.toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(within(table).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(table).queryByText("Grace Hopper")).not.toBeInTheDocument();
  });

  it("applies the date range and shows an empty state when no tickets match", async () => {
    renderWorkload();
    await screen.findByLabelText("Start date");

    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2030-01-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2030-01-02" },
    });

    expect(
      screen.getByText("No active workload in the selected date range"),
    ).toBeInTheDocument();
  });

  it("pre-filters by the agentId query parameter", async () => {
    nav.search = "?agentId=11";
    renderWorkload();
    const table = await screen.findByRole("table");

    expect(within(table).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(table).queryByText("Alan Turing")).not.toBeInTheDocument();
  });

  it("falls back to all agents when agentId is outside the roster", async () => {
    nav.search = "?agentId=99";
    renderWorkload();
    const table = await screen.findByRole("table");

    expect(within(table).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(table).getByText("Alan Turing")).toBeInTheDocument();
    expect(screen.getByLabelText("Agent")).toHaveValue("");
  });

  it("shows an error state with retry", async () => {
    mocks.getDepartmentTickets.mockRejectedValue(new Error("Backend down"));
    renderWorkload();

    expect(
      await screen.findByText("Could not load agent workload"),
    ).toBeInTheDocument();
    expect(screen.getByText("Backend down")).toBeInTheDocument();

    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(
      screen.queryByText("Could not load agent workload"),
    ).not.toBeInTheDocument();
  });
});
