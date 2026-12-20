import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SlaComplianceDto, TicketResponse } from "@/types/api";
import { SlaPerformance } from "./sla-performance";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/admin/sla/performance",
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
  getSlaComplianceReport: vi.fn(),
}));

vi.mock("@/features/admin-dashboard/api", () => ({
  getAdminTickets: mocks.getAdminTickets,
}));

vi.mock("@/features/manager-reports/api", () => ({
  getSlaComplianceReport: mocks.getSlaComplianceReport,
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
    LineChart: stub("LineChart"),
    Line: stub("Line"),
  };
});

const COMPLIANCE: SlaComplianceDto = {
  totalTrackedTickets: 5,
  responseMetCount: 3,
  responseBreachedCount: 2,
  responseComplianceRate: 60,
  resolutionMetCount: 2,
  resolutionBreachedCount: 2,
  resolutionComplianceRate: 50,
};

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Issue ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Hardware",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    createdById: 2,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 7,
    departmentName: "IT Operations",
    resolutionNote: null,
    slaDueAt: "2026-12-10T10:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, {
    priority: "CRITICAL",
    status: "RESOLVED",
    slaStatus: "MET",
    slaDueAt: "2026-12-10T10:00:00.000Z",
    resolvedAt: "2026-12-10T09:00:00.000Z",
  }),
  ticket(2, {
    priority: "CRITICAL",
    slaStatus: "BREACHED",
    slaDueAt: "2026-11-15T10:00:00.000Z",
    resolvedAt: null,
  }),
  ticket(3, {
    priority: "HIGH",
    status: "CLOSED",
    slaStatus: "BREACHED",
    slaDueAt: "2026-11-20T10:00:00.000Z",
    resolvedAt: "2026-11-21T10:00:00.000Z",
    departmentId: 8,
    departmentName: "Finance",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket(4, {
    priority: "MEDIUM",
    status: "RESOLVED",
    slaStatus: "MET",
    slaDueAt: "2026-12-12T10:00:00.000Z",
    resolvedAt: "2026-12-11T10:00:00.000Z",
    departmentId: 8,
    departmentName: "Finance",
  }),
  ticket(5, {
    priority: "LOW",
    slaStatus: "AT_RISK",
    slaDueAt: null,
    departmentId: null,
    departmentName: null,
    assignedToId: null,
    assignedToName: null,
    title: "Laptop request",
  }),
  ticket(6, {
    priority: "LOW",
    status: "CANCELLED",
    slaStatus: "N/A",
    slaDueAt: null,
  }),
  ticket(7, {
    priority: "LOW",
    slaStatus: null,
    slaDueAt: null,
  }),
];

function renderPerformance() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SlaPerformance />
    </QueryClientProvider>,
  );
}

function cardsRegion() {
  return screen.getByRole("region", { name: "SLA performance summary" });
}

function card(title: string) {
  return within(cardsRegion()).getByText(title).closest("[data-slot='card']") as HTMLElement;
}

function performanceTable() {
  return screen.getByRole("table", { name: "SLA performance tickets" });
}

describe("SlaPerformance", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    nav.state.pathname = "/admin/sla/performance";
    nav.state.search = "";
    mocks.getAdminTickets.mockResolvedValue(TICKETS);
    mocks.getSlaComplianceReport.mockResolvedValue(COMPLIANCE);
  });

  it("renders summary cards, documented gaps, charts and tracked tickets", async () => {
    renderPerformance();

    expect(
      await screen.findByRole("heading", { level: 1, name: "SLA Performance" }),
    ).toBeInTheDocument();
    await within(await screen.findByRole("table", { name: "SLA performance tickets" })).findByText("SD-1001");

    expect(within(card("Total SLA Records")).getByText("5")).toBeInTheDocument();
    expect(within(card("SLA Met")).getByText("2")).toBeInTheDocument();
    expect(within(card("SLA Breached")).getByText("2")).toBeInTheDocument();
    expect(
      within(card("Response SLA Compliance")).getByText("60%"),
    ).toBeInTheDocument();
    expect(
      within(card("Resolution SLA Compliance")).getByText("50%"),
    ).toBeInTheDocument();

    for (const heading of [
      "Compliance by Priority",
      "Compliance by Department",
      "Breaches over Time",
    ]) {
      expect(
        screen.getByRole("heading", { level: 2, name: heading }),
      ).toBeInTheDocument();
    }

    expect(screen.getByRole("note")).toHaveTextContent(
      /first-response deadline/i,
    );
    expect(screen.getByRole("note")).toHaveTextContent(
      /derived from the admin ticket list/i,
    );

    const priorityData = screen.getByRole("table", {
      name: "SLA compliance by priority data",
    });
    const critical = within(priorityData)
      .getByText("Critical")
      .closest("tr") as HTMLElement;
    expect(within(critical).getByText("50%")).toBeInTheDocument();

    const departmentData = screen.getByRole("table", {
      name: "SLA compliance by department data",
    });
    expect(within(departmentData).getByText("Finance")).toBeInTheDocument();
    expect(
      within(departmentData).getByText("Unassigned Department"),
    ).toBeInTheDocument();

    const trend = screen.getByRole("table", {
      name: "SLA breaches over time data",
    });
    expect(within(trend).getByText("Nov 2026")).toBeInTheDocument();
    expect(within(trend).getByText("2")).toBeInTheDocument();

    const table = performanceTable();
    for (const header of [
      "Ticket Number",
      "Priority",
      "Department",
      "Agent",
      "Response Deadline",
      "Resolution Deadline",
      "SLA Status",
    ]) {
      expect(
        within(table).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(5);
    expect(within(table).queryByText("SD-1006")).toBeNull();

    const first = within(table)
      .getByText("SD-1001")
      .closest("tr") as HTMLElement;
    expect(within(first).getByText("Critical")).toBeInTheDocument();
    expect(within(first).getByText("IT Operations")).toBeInTheDocument();
    expect(within(first).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(first).getByText("Met")).toBeInTheDocument();
    expect(
      within(first).getByTitle("Not provided by the tickets API"),
    ).toBeInTheDocument();
    expect(
      within(first).getByRole("link", { name: "SD-1001" }),
    ).toHaveAttribute("href", "/admin/tickets?ticket=1");
  });

  it("falls back to ticket-derived metrics when the compliance report fails", async () => {
    mocks.getSlaComplianceReport.mockRejectedValueOnce({
      status: 500,
      message: "Report service unavailable",
      fieldErrors: {},
    });
    renderPerformance();

    expect(
      await screen.findByText(/Compliance report unavailable/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Report service unavailable/)).toBeInTheDocument();
    expect(within(card("Total SLA Records")).getByText("5")).toBeInTheDocument();
    expect(within(card("SLA Met")).getByText("2")).toBeInTheDocument();
    expect(within(card("SLA Breached")).getByText("2")).toBeInTheDocument();
    expect(
      within(card("Response SLA Compliance")).getByText("—"),
    ).toBeInTheDocument();
    expect(
      within(card("Resolution SLA Compliance")).getByText("50%"),
    ).toBeInTheDocument();
  });

  it("filters tickets by search, priority, department and SLA status", async () => {
    const user = userEvent.setup();
    renderPerformance();
    await within(await screen.findByRole("table", { name: "SLA performance tickets" })).findByText("SD-1001");

    await user.selectOptions(screen.getByLabelText("Priority"), "CRITICAL");
    await user.selectOptions(screen.getByLabelText("SLA Status"), "BREACHED");
    await waitFor(() => {
      expect(within(performanceTable()).queryByText("SD-1001")).toBeNull();
    });
    expect(within(performanceTable()).getByText("SD-1002")).toBeInTheDocument();
    expect(nav.state.search).toContain("priority=CRITICAL");
    expect(nav.state.search).toContain("slaStatus=BREACHED");

    await user.selectOptions(screen.getByLabelText("SLA Status"), "");
    await user.selectOptions(screen.getByLabelText("Priority"), "");
    await user.selectOptions(screen.getByLabelText("Department"), "8");
    await waitFor(() => {
      expect(within(performanceTable()).queryByText("SD-1001")).toBeNull();
    });
    expect(within(performanceTable()).getByText("SD-1003")).toBeInTheDocument();
    expect(within(performanceTable()).getByText("SD-1004")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Department"), "");
    await user.type(screen.getByLabelText("Search SLA tickets"), "laptop");
    await waitFor(() => {
      expect(within(performanceTable()).getByText("SD-1005")).toBeInTheDocument();
      expect(within(performanceTable()).queryByText("SD-1001")).toBeNull();
    });
  });

  it("shows an empty state when no tickets carry an SLA status", async () => {
    mocks.getAdminTickets.mockResolvedValueOnce([
      TICKETS[5],
      TICKETS[6],
    ]);
    renderPerformance();

    expect(
      await screen.findByText("No tracked SLA tickets"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
  });

  it("restores URL-backed filters and clamps stale pagination state", async () => {
    nav.state.search =
      "?priority=CRITICAL&slaStatus=BREACHED&departmentId=invalid&page=99";
    renderPerformance();

    await waitFor(() => {
      expect(within(performanceTable()).getByText("SD-1002")).toBeInTheDocument();
    });
    expect(within(performanceTable()).queryByText("SD-1001")).toBeNull();
    expect(screen.getByLabelText("Priority")).toHaveValue("CRITICAL");
    expect(screen.getByLabelText("SLA Status")).toHaveValue("BREACHED");
    expect(screen.getByLabelText("Department")).toHaveValue("");
  });

  it("shows an error state and retries loading tickets", async () => {
    const user = userEvent.setup();
    mocks.getAdminTickets.mockRejectedValueOnce({
      status: 500,
      message: "Tickets service unavailable",
      fieldErrors: {},
    });
    renderPerformance();

    expect(
      await screen.findByText("Could not load SLA performance"),
    ).toBeInTheDocument();
    expect(screen.getByText("Tickets service unavailable")).toBeInTheDocument();

    mocks.getAdminTickets.mockResolvedValue(TICKETS);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("table", { name: "SLA performance tickets" }),
    ).toBeInTheDocument();
  });
});
