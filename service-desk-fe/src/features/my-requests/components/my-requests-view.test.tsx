import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryResponse, TicketResponse } from "@/types/api";
import { MyRequestsView } from "./my-requests-view";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/employee/my-requests",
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
    usePathname: () => {
      const pathname = React.useSyncExternalStore(
        nav.subscribe,
        () => nav.state.pathname,
      );
      return pathname;
    },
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
  getMyTickets: vi.fn(),
  getCategories: vi.fn(),
}));

vi.mock("../api", () => ({
  getMyTickets: mocks.getMyTickets,
}));

vi.mock("@/features/tickets/api", () => ({
  getCategories: mocks.getCategories,
}));

const CATEGORIES: CategoryResponse[] = [
  {
    id: 1,
    name: "Network",
    description: "Connectivity issues",
    defaultDepartmentId: 1,
    defaultDepartmentName: "IT",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
    name: "Hardware",
    description: "Laptop and printer issues",
    defaultDepartmentId: 1,
    defaultDepartmentName: "IT",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 3,
    name: "Access",
    description: "Accounts and access",
    defaultDepartmentId: 1,
    defaultDepartmentName: "IT",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
];

function makeTicket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Follow-up request ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "OPEN",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: `2026-12-${String(id).padStart(2, "0")}T10:00:00.000Z`,
    updatedAt: `2026-12-${String(13 - id).padStart(2, "0")}T10:00:00.000Z`,
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  makeTicket(1, {
    title: "VPN disconnects every 10 minutes",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "IN_PROGRESS",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-12T10:00:00.000Z",
  }),
  makeTicket(2, {
    title: "Printer jam on floor 3",
    categoryId: 2,
    categoryName: "Hardware",
    priority: "LOW",
    status: "NEW",
    createdAt: "2026-12-02T10:00:00.000Z",
    updatedAt: "2026-12-11T10:00:00.000Z",
  }),
  makeTicket(3, {
    title: "VPN access for contractor",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "WAITING_FOR_EMPLOYEE",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    createdAt: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  }),
  makeTicket(4, {
    title: "Email account locked",
    categoryId: 3,
    categoryName: "Access",
    priority: "CRITICAL",
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    slaStatus: "AT_RISK",
    createdAt: "2026-12-04T10:00:00.000Z",
    updatedAt: "2026-12-09T10:00:00.000Z",
  }),
  makeTicket(5, {
    title: "Old laptop return",
    categoryId: 2,
    categoryName: "Hardware",
    priority: "LOW",
    status: "CLOSED",
    slaStatus: "BREACHED",
    createdAt: "2026-12-05T10:00:00.000Z",
    updatedAt: "2026-12-08T10:00:00.000Z",
  }),
  ...Array.from({ length: 7 }, (_, index) => makeTicket(index + 6)),
];

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MyRequestsView />
    </QueryClientProvider>,
  );
}

function expectStatCard(region: HTMLElement, title: string, value: string) {
  const titleElement = within(region).getByText(title);
  const card = titleElement.closest('[data-slot="card"]');
  expect(card).not.toBeNull();
  expect(within(card as HTMLElement).getByText(value)).toBeInTheDocument();
}

async function findTable() {
  return screen.findByRole("table", { name: "My requests" });
}

describe("MyRequestsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.pathname = "/employee/my-requests";
    nav.state.search = "";
    mocks.getMyTickets.mockResolvedValue(TICKETS);
    mocks.getCategories.mockResolvedValue(CATEGORIES);
  });

  it("renders summary cards, table columns, SLA badges, actions and pagination beyond page 1", async () => {
    renderView();

    expect(
      screen.getByRole("heading", { level: 1, name: "My Requests" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create New Ticket" }),
    ).toHaveAttribute("href", "/employee/create-ticket");

    const summary = await screen.findByRole("region", {
      name: "Request summary",
    });
    expectStatCard(summary, "Total Requests", "12");
    expectStatCard(summary, "New", "1");
    expectStatCard(summary, "Open", "7");
    expectStatCard(summary, "In Progress", "1");
    expectStatCard(summary, "Waiting for My Response", "1");
    expectStatCard(summary, "Resolved", "1");
    expectStatCard(summary, "Closed", "1");

    const table = await findTable();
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

    const firstRow = within(table).getByText("SD-1001").closest("tr") as HTMLElement;
    expect(
      within(firstRow).getByText("VPN disconnects every 10 minutes"),
    ).toBeInTheDocument();
    expect(within(firstRow).getByText("Network")).toBeInTheDocument();
    expect(within(firstRow).getByText("High")).toBeInTheDocument();
    expect(within(firstRow).getByText("In Progress")).toBeInTheDocument();
    expect(within(firstRow).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(firstRow).getByText("Dec 1, 2026")).toBeInTheDocument();
    expect(
      within(firstRow).getByRole("link", { name: "View details for SD-1001" }),
    ).toHaveAttribute("href", "/employee/my-requests?ticket=1");
    expect(
      within(firstRow).getByRole("link", { name: "Add comment to SD-1001" }),
    ).toHaveAttribute(
      "href",
      "/employee/my-requests?ticket=1&action=comment",
    );
    expect(
      within(firstRow).getByRole("link", { name: "Respond to agent for SD-1001" }),
    ).toHaveAttribute(
      "href",
      "/employee/my-requests?ticket=1&action=respond",
    );
    expect(
      within(firstRow).getByRole("link", { name: "View history for SD-1001" }),
    ).toHaveAttribute(
      "href",
      "/employee/my-requests?ticket=1&action=history",
    );

    const slaRow = within(table).getByText("SD-1004").closest("tr") as HTMLElement;
    expect(within(slaRow).getByText("Resolved")).toBeInTheDocument();
    expect(within(slaRow).getByText("At Risk")).toBeInTheDocument();
    const breachedRow = within(table).getByText("SD-1005").closest("tr") as HTMLElement;
    expect(within(breachedRow).getByText("Breached")).toBeInTheDocument();
    const unassignedRow = within(table)
      .getByText("SD-1002")
      .closest("tr") as HTMLElement;
    expect(within(unassignedRow).getByText("Unassigned")).toBeInTheDocument();

    expect(screen.getByText("Showing 1–10 of 12")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(within(table).queryByText("SD-1011")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    await waitFor(() =>
      expect(nav.replace).toHaveBeenCalledWith(
        "/employee/my-requests?page=2",
        { scroll: false },
      ),
    );
    const secondPageRow = await within(table).findByText("SD-1011");
    expect(secondPageRow).toBeInTheDocument();
    expect(within(table).queryByText("SD-1001")).not.toBeInTheDocument();
    expect(screen.getByText("Showing 11–12 of 12")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  });

  it("preserves the list query in row action links", async () => {
    nav.state.search = "?status=IN_PROGRESS";
    renderView();

    const table = await findTable();
    const row = within(table).getByText("SD-1001").closest("tr") as HTMLElement;
    expect(
      within(row).getByRole("link", { name: "View details for SD-1001" }),
    ).toHaveAttribute(
      "href",
      "/employee/my-requests?status=IN_PROGRESS&ticket=1",
    );
    expect(
      within(row).getByRole("link", { name: "Add comment to SD-1001" }),
    ).toHaveAttribute(
      "href",
      "/employee/my-requests?status=IN_PROGRESS&ticket=1&action=comment",
    );
  });

  it("serializes all filters to the URL and clear all restores the full list", async () => {
    renderView();
    const table = await findTable();

    fireEvent.change(screen.getByLabelText("Status"), {
      target: { value: "IN_PROGRESS" },
    });
    await waitFor(() =>
      expect(within(table).queryByText("SD-1002")).not.toBeInTheDocument(),
    );
    expect(within(table).getByText("SD-1001")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Ticket number"), {
      target: { value: "SD-1001" },
    });
    fireEvent.keyDown(screen.getByLabelText("Ticket number"), {
      key: "Enter",
    });
    fireEvent.change(screen.getByLabelText("Subject"), {
      target: { value: "vpn" },
    });
    fireEvent.keyDown(screen.getByLabelText("Subject"), { key: "Enter" });
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "1" },
    });
    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "HIGH" },
    });
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-01" },
    });

    await waitFor(() =>
      expect(
        Object.fromEntries(new URLSearchParams(nav.state.search)),
      ).toEqual({
        status: "IN_PROGRESS",
        ticketNumber: "SD-1001",
        subject: "vpn",
        categoryId: "1",
        priority: "HIGH",
        createdFrom: "2026-12-01",
        createdTo: "2026-12-01",
      }),
    );
    expect(within(table).getByText("SD-1001")).toBeInTheDocument();
    expect(within(table).queryByText("SD-1002")).not.toBeInTheDocument();

    // Summary cards stay based on all own requests, not the filtered subset.
    const summary = screen.getByRole("region", { name: "Request summary" });
    expectStatCard(summary, "Total Requests", "12");

    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));

    await waitFor(() =>
      expect(nav.replace).toHaveBeenLastCalledWith("/employee/my-requests", {
        scroll: false,
      }),
    );
    expect(await within(table).findByText("SD-1002")).toBeInTheDocument();
    expect(within(table).getByText("SD-1001")).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue("");
    expect(screen.getByLabelText("Start date")).toHaveValue("");
    expect(screen.getByLabelText("End date")).toHaveValue("");
  });

  it("shows the no-requests empty state when the employee has no tickets", async () => {
    mocks.getMyTickets.mockResolvedValueOnce([]);
    renderView();

    expect(await screen.findByText("No requests yet")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create your first ticket" }),
    ).toHaveAttribute("href", "/employee/create-ticket");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const summary = screen.getByRole("region", { name: "Request summary" });
    expectStatCard(summary, "Total Requests", "0");
  });

  it("shows a filtered no-results state and restores the list from its clear button", async () => {
    nav.state.search = "?subject=nothing-matches";
    renderView();

    expect(
      await screen.findByText("No requests match your filters"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText("No requests yet")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() => expect(nav.state.search).toBe(""));
    const table = await findTable();
    expect(within(table).getByText("SD-1001")).toBeInTheDocument();
    expect(within(table).getByText("SD-1002")).toBeInTheDocument();
  });

  it("shows loading then an error state with retry", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mocks.getMyTickets.mockImplementationOnce(async () => {
      await gate;
      return TICKETS;
    });

    renderView();
    expect(
      screen.getByRole("status", { name: "Loading my requests" }),
    ).toBeInTheDocument();
    release();
    await findTable();
  });

  it("shows an error state and retries the tickets request", async () => {
    mocks.getMyTickets.mockRejectedValueOnce(new Error("Network down"));
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your requests");
    expect(alert).toHaveTextContent("Network down");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await findTable();
    expect(mocks.getMyTickets).toHaveBeenCalledTimes(2);
  });

  it("sorts by a column through the URL state", async () => {
    renderView();
    const table = await findTable();

    fireEvent.click(within(table).getByRole("button", { name: "Priority" }));
    await waitFor(() =>
      expect(
        Object.fromEntries(new URLSearchParams(nav.state.search)),
      ).toEqual({ sortBy: "priority", direction: "ASC" }),
    );
    await waitFor(() => {
      const rows = within(table).getAllByRole("row").slice(1);
      expect(within(rows[0]).getByText("SD-1002")).toBeInTheDocument();
    });

    fireEvent.click(within(table).getByRole("button", { name: "Priority" }));
    await waitFor(() => {
      const rows = within(table).getAllByRole("row").slice(1);
      expect(within(rows[0]).getByText("SD-1004")).toBeInTheDocument();
    });
  });
});
