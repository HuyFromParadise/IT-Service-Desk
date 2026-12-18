import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TicketResponse } from "@/types/api";
import { AgentQueueView } from "./agent-queue-view";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/agent/queue",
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
}));

vi.mock("@/features/tickets/api", () => ({
  getMyAssignedTickets: mocks.getMyAssignedTickets,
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
    status: "NEW",
    priority: "HIGH",
    slaDueAt: "2026-12-19T10:00:00.000Z",
    slaStatus: "ON_TRACK",
  }),
  ticket(2, {
    status: "NEW",
    priority: "LOW",
    slaDueAt: "2026-12-21T10:00:00.000Z",
  }),
  ticket(3, {
    status: "IN_PROGRESS",
    priority: "HIGH",
    slaDueAt: "2026-12-20T10:00:00.000Z",
  }),
  ticket(4, {
    status: "WAITING_FOR_EMPLOYEE",
    slaDueAt: "2026-12-18T11:00:00.000Z",
    slaStatus: "BREACHED",
  }),
  ticket(5, { status: "REOPENED", priority: "HIGH" }),
  ticket(6, { status: "RESOLVED" }),
];

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AgentQueueView />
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

describe("AgentQueueView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.search = "";
    mocks.getMyAssignedTickets.mockResolvedValue(ROWS);
  });

  it("shows the four workflow tabs with dataset counts", async () => {
    renderView();
    await screen.findByRole("table");

    expect(
      screen.getByRole("tab", { name: "New Assigned (2)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "In Progress (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Waiting for Employee (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: "Reopened (1)" }),
    ).toBeInTheDocument();
  });

  it("orders the default tab by SLA urgency and flips direction from the header", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    expect(rowNumbers()).toEqual(["SD-1001", "SD-1002"]);
    expect(
      screen.getByRole("tab", { name: "New Assigned (2)" }),
    ).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByRole("button", { name: /SLA Deadline/ }));

    await waitFor(() =>
      expect(nav.state.search).toContain("direction=DESC"),
    );
    expect(rowNumbers()).toEqual(["SD-1002", "SD-1001"]);
  });

  it("switches tabs through the URL and keeps the queue scoped", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    await user.click(screen.getByRole("tab", { name: "In Progress (1)" }));

    await waitFor(() =>
      expect(nav.state.search).toContain("tab=in-progress"),
    );
    expect(rowNumbers()).toEqual(["SD-1003"]);
  });

  it("falls back to the first tab for unknown tab values", async () => {
    nav.state.search = "?tab=bogus";
    renderView();
    await screen.findByRole("table");

    expect(
      screen.getByRole("tab", { name: "New Assigned (2)" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(rowNumbers()).toEqual(["SD-1001", "SD-1002"]);
  });

  it("filters the queue by priority through the URL", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    await user.selectOptions(screen.getByLabelText("Priority"), "HIGH");

    await waitFor(() =>
      expect(nav.state.search).toContain("priority=HIGH"),
    );
    expect(rowNumbers()).toEqual(["SD-1001"]);
  });

  it("shows an empty state for a queue with no tickets", async () => {
    const user = userEvent.setup();
    mocks.getMyAssignedTickets.mockResolvedValue(
      ROWS.filter((row) => row.status !== "REOPENED"),
    );
    renderView();
    await screen.findByRole("table");

    expect(
      screen.getByRole("tab", { name: "Reopened (0)" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Reopened (0)" }));

    expect(
      await screen.findByText("No tickets in this queue"),
    ).toBeInTheDocument();
  });

  it("shows an error state and retries loading", async () => {
    const user = userEvent.setup();
    mocks.getMyAssignedTickets
      .mockRejectedValueOnce(new Error("Queue unavailable"))
      .mockResolvedValue(ROWS);
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load the ticket queue");
    expect(alert).toHaveTextContent("Queue unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("table");
    expect(mocks.getMyAssignedTickets).toHaveBeenCalledTimes(2);
  });
});
