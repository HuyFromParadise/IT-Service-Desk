import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TicketResponse } from "@/types/api";
import { AgentMyTicketsView } from "./agent-my-tickets-view";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/agent/my-tickets",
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
  getMyAssignedTickets: vi.fn(),
  changeTicketStatus: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/features/tickets/api", () => ({
  getMyAssignedTickets: mocks.getMyAssignedTickets,
}));

vi.mock("@/features/ticket-detail/api", () => ({
  changeTicketStatus: mocks.changeTicketStatus,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Subject ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "OPEN",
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

const ROWS: TicketResponse[] = [
  ticket(1, {
    priority: "HIGH",
    slaDueAt: "2099-12-20T10:00:00.000Z",
    slaStatus: "ON_TRACK",
    updatedAt: "2026-12-18T08:00:00.000Z",
  }),
  ticket(2, { status: "NEW", priority: "LOW", updatedAt: "2026-12-17T09:00:00.000Z" }),
  ticket(3, {
    status: "WAITING_FOR_EMPLOYEE",
    updatedAt: "2026-12-18T07:00:00.000Z",
  }),
  ticket(4, {
    status: "RESOLVED",
    priority: "HIGH",
    resolvedAt: "2026-12-18T06:00:00.000Z",
    updatedAt: "2026-12-16T09:00:00.000Z",
  }),
  ticket(5, {
    priority: "CRITICAL",
    slaDueAt: "2026-12-18T11:00:00.000Z",
    slaStatus: "BREACHED",
    updatedAt: "2026-12-18T09:30:00.000Z",
  }),
];

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AgentMyTicketsView />
    </QueryClientProvider>,
  );
}

function rowNumbers(): string[] {
  const table = screen.getByRole("table");
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent?.trim() ?? "");
}

describe("AgentMyTicketsView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.search = "";
    mocks.getMyAssignedTickets.mockResolvedValue(ROWS);
    mocks.changeTicketStatus.mockImplementation((id: number) =>
      Promise.resolve(ticket(id, { status: "IN_PROGRESS" })),
    );
  });

  it("shows a loading state", () => {
    mocks.getMyAssignedTickets.mockReturnValue(new Promise(() => {}));
    renderView();

    expect(
      screen.getByRole("status", { name: "Loading assigned tickets" }),
    ).toBeInTheDocument();
  });

  it("renders the assignment summary cards from the dataset", async () => {
    renderView();
    const summary = await screen.findByRole("region", {
      name: "Assignment summary",
    });

    expect(within(summary).getByText("Total Assigned")).toBeInTheDocument();
    expect(cardValue(summary, "Total Assigned")).toBe("5");
    expect(cardValue(summary, "New")).toBe("1");
    expect(cardValue(summary, "In Progress")).toBe("0");
    expect(cardValue(summary, "Waiting for Employee")).toBe("1");
    expect(cardValue(summary, "Resolved")).toBe("1");
    expect(cardValue(summary, "Overdue")).toBe("1");
  });

  it("lists assigned tickets with the shared columns in updated order", async () => {
    renderView();
    await screen.findByRole("table");

    expect(rowNumbers()).toEqual([
      "SD-1005",
      "SD-1001",
      "SD-1003",
      "SD-1002",
      "SD-1004",
    ]);
    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("columnheader", { name: /Created By/ }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("link", { name: "SD-1001" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=1");
  });

  it("filters by status through the URL and clears back to the full list", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    await user.selectOptions(screen.getByLabelText("Status"), "OPEN");

    await waitFor(() =>
      expect(nav.state.search).toContain("status=OPEN"),
    );
    expect(rowNumbers()).toEqual(["SD-1005", "SD-1001"]);

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(nav.state.search).toBe(""));
    expect(rowNumbers()).toHaveLength(5);
  });

  it("sorts by priority from the table header through the URL", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: /Priority/ }));

    await waitFor(() =>
      expect(nav.state.search).toContain("sortBy=priority&direction=ASC"),
    );
    expect(rowNumbers()).toEqual([
      "SD-1005",
      "SD-1001",
      "SD-1004",
      "SD-1003",
      "SD-1002",
    ]);
  });

  it("offers status-dependent workflow actions and disables them while pending", async () => {
    const user = userEvent.setup();
    let resolveStatus!: (value: TicketResponse) => void;
    mocks.changeTicketStatus.mockReturnValueOnce(
      new Promise<TicketResponse>((resolve) => {
        resolveStatus = resolve;
      }),
    );
    renderView();
    const table = await screen.findByRole("table");

    // Sorted rows: SD-1005, SD-1001 (OPEN), SD-1003 (WAITING), SD-1002 (NEW), SD-1004 (RESOLVED).
    const rows = within(table).getAllByRole("row").slice(1);
    expect(
      within(rows[3]).queryByRole("button", { name: /Working/ }),
    ).not.toBeInTheDocument();
    expect(
      within(rows[4]).queryByRole("button", { name: /Working/ }),
    ).not.toBeInTheDocument();

    await user.click(
      within(rows[1]).getByRole("button", { name: "Start Working" }),
    );
    const pendingButton = within(rows[1]).getByRole("button", {
      name: "Start Working",
    });
    expect(pendingButton).toBeDisabled();

    await user.click(
      within(rows[2]).getByRole("button", { name: "Continue Working" }),
    );

    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
        1,
        "IN_PROGRESS",
      ),
    );
    expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
      3,
      "IN_PROGRESS",
    );

    resolveStatus(ticket(1, { status: "IN_PROGRESS" }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "Ticket moved to In Progress",
      ),
    );
  });

  it("shows an error state and retries loading", async () => {
    const user = userEvent.setup();
    mocks.getMyAssignedTickets
      .mockRejectedValueOnce(new Error("Tickets unavailable"))
      .mockResolvedValue(ROWS);
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load your tickets");
    expect(alert).toHaveTextContent("Tickets unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("table");
    expect(mocks.getMyAssignedTickets).toHaveBeenCalledTimes(2);
  });

  it("shows an empty state when nothing is assigned", async () => {
    mocks.getMyAssignedTickets.mockResolvedValue([]);
    renderView();

    expect(
      await screen.findByText("No tickets assigned"),
    ).toBeInTheDocument();
  });
});

function cardValue(region: HTMLElement, title: string): string {
  const heading = within(region).getByText(title);
  const card = heading.closest('[data-slot="card"]');
  if (!card) throw new Error(`Card not found for ${title}`);
  const value = card.querySelector("p");
  return value?.textContent?.trim() ?? "";
}
