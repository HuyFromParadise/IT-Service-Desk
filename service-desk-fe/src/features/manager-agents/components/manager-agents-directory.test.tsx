import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ManagerDashboardResponse,
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { ManagerAgentsDirectory } from "./manager-agents-directory";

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
    status: "NEW",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
  ticket({
    id: 2,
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
    resolvedAt: iso(-1),
    createdAt: iso(-5),
  }),
  ticket({
    id: 4,
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket({
    id: 5,
    status: "NEW",
    assignedToId: 99,
    assignedToName: "Other Dept Agent",
  }),
];

function renderDirectory() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ManagerAgentsDirectory />
    </QueryClientProvider>,
  );
}

describe("ManagerAgentsDirectory", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getManagerDashboard.mockResolvedValue(DASHBOARD);
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
  });

  it("shows a loading state while agent data loads", () => {
    mocks.getManagerDashboard.mockReturnValue(new Promise(() => {}));
    mocks.getDepartmentTickets.mockReturnValue(new Promise(() => {}));
    renderDirectory();

    expect(
      screen.getByRole("status", { name: "Loading department agents" }),
    ).toBeInTheDocument();
  });

  it("renders department agents with aggregates and excludes non-roster agents", async () => {
    renderDirectory();

    const table = await screen.findByRole("table");
    expect(
      screen.getByRole("heading", { level: 1, name: "Agent List" }),
    ).toBeInTheDocument();
    expect(mocks.getDepartmentAgentRoster).toHaveBeenCalledWith(7);
    expect(within(table).getByText("Employee Code")).toBeInTheDocument();
    expect(within(table).getByText("Account Status")).toBeInTheDocument();

    const graceRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("Grace Hopper"));
    expect(graceRow).toBeDefined();
    const graceCells = within(graceRow as HTMLElement).getAllByRole("cell");
    expect(graceCells.map((cell) => cell.textContent)).toEqual([
      "GHGrace Hopper",
      "grace@company.com",
      "—",
      "Active",
      "2",
      "1",
      "1",
      "1",
      "View",
    ]);

    const adaRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("Ada Lovelace"));
    const adaCells = within(adaRow as HTMLElement).getAllByRole("cell");
    expect(adaCells[3]).toHaveTextContent("Inactive");
    expect(adaCells[4]).toHaveTextContent("0");

    expect(within(table).queryByText("Other Dept Agent")).not.toBeInTheDocument();
    expect(within(table).queryByText("Agent 99")).not.toBeInTheDocument();
  });

  it("sorts columns and toggles direction", async () => {
    renderDirectory();
    const table = await screen.findByRole("table");
    const rowNames = () =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");

    expect(rowNames().map((text) => text.replace(/^[A-Z]{2}/, ""))).toEqual([
      "Ada Lovelace",
      "Alan Turing",
      "Grace Hopper",
    ]);

    const assignedHeader = within(table).getByRole("button", {
      name: /Assigned Tickets/,
    });
    fireEvent.click(assignedHeader);
    expect(rowNames().map((text) => text.replace(/^[A-Z]{2}/, ""))).toEqual([
      "Ada Lovelace",
      "Alan Turing",
      "Grace Hopper",
    ]);

    fireEvent.click(assignedHeader);
    expect(rowNames().map((text) => text.replace(/^[A-Z]{2}/, ""))).toEqual([
      "Grace Hopper",
      "Alan Turing",
      "Ada Lovelace",
    ]);
  });

  it("links each agent to their detail view", async () => {
    renderDirectory();
    const table = await screen.findByRole("table");
    const graceRow = within(table)
      .getAllByRole("row")
      .find((row) => within(row).queryByText("Grace Hopper"));
    const link = within(graceRow as HTMLElement).getByRole("link", {
      name: "Grace Hopper",
    });
    expect(link).toHaveAttribute("href", "/manager/agents?agent=11");
    expect(
      within(graceRow as HTMLElement).getByRole("link", {
        name: "View agent Grace Hopper",
      }),
    ).toHaveAttribute("href", "/manager/agents?agent=11");
  });

  it("shows empty state when the manager has no department", async () => {
    mocks.getManagerDashboard.mockResolvedValue({
      ...DASHBOARD,
      departmentId: null,
      departmentName: null,
    });
    renderDirectory();

    expect(
      await screen.findByText("No department assigned"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Could not load department agents")).not.toBeInTheDocument();
    expect(mocks.getDepartmentAgentRoster).not.toHaveBeenCalled();
    expect(mocks.getDepartmentTickets).not.toHaveBeenCalled();
  });

  it("shows empty state when the department has no agents", async () => {
    mocks.getDepartmentAgentRoster.mockResolvedValue([]);
    renderDirectory();

    expect(
      await screen.findByText("No agents in this department"),
    ).toBeInTheDocument();
  });

  it("shows an error state with retry when loading fails", async () => {
    mocks.getDepartmentTickets.mockRejectedValue(new Error("Backend down"));
    renderDirectory();

    expect(
      await screen.findByText("Could not load department agents"),
    ).toBeInTheDocument();
    expect(screen.getByText("Backend down")).toBeInTheDocument();

    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(
      screen.queryByText("Could not load department agents"),
    ).not.toBeInTheDocument();
  });
});
