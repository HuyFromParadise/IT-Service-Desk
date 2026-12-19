import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  TicketHistoryResponse,
  TicketResponse,
} from "@/types/api";
import type { TicketHistoryBundle } from "../model";
import { ManagerAssignmentHistory } from "./manager-assignment-history";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/manager/assignments/history",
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
  getDepartmentAssignmentHistory: vi.fn(),
}));

vi.mock("../api", () => ({
  getDepartmentAssignmentHistory: mocks.getDepartmentAssignmentHistory,
}));

function ticket(id: number, overrides: Partial<TicketResponse> = {}) {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Issue ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "MEDIUM",
    status: "NEW",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 2,
    departmentName: "Network Administration",
    resolutionNote: null,
    slaDueAt: null,
    slaStatus: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  } satisfies TicketResponse;
}

function history(
  id: number,
  ticketId: number,
  overrides: Partial<TicketHistoryResponse> = {},
): TicketHistoryResponse {
  return {
    id,
    ticketId,
    changedById: 9,
    changedByName: "Morgan Manager",
    actionType: "ASSIGNED",
    fieldName: "assignedTo",
    oldValue: "Unassigned",
    newValue: "Grace Hopper",
    note: "Initial assignment",
    createdAt: `2026-12-1${id}T10:00:00.000Z`,
    ...overrides,
  };
}

const BUNDLES: TicketHistoryBundle[] = [
  {
    ticket: ticket(1),
    history: [
      history(1, 1, {
        oldValue: null,
        newValue: "Grace Hopper",
        note: "Initial assignment",
        createdAt: "2026-12-11T10:00:00.000Z",
      }),
      history(2, 1, {
        actionType: "PRIORITY_CHANGED",
        fieldName: "priority",
        oldValue: "MEDIUM",
        newValue: "HIGH",
        note: "Severity changed",
        createdAt: "2026-12-12T10:00:00.000Z",
      }),
      history(3, 1, {
        actionType: "REASSIGNED",
        oldValue: "Grace Hopper",
        newValue: "Alan Turing",
        note: "Load balancing",
        changedById: 10,
        changedByName: "Jordan Lead",
        createdAt: "2026-12-13T10:00:00.000Z",
      }),
    ],
  },
  {
    ticket: ticket(2, { ticketNumber: "SD-1002" }),
    history: [
      history(5, 2, {
        oldValue: "Unassigned",
        newValue: "Rita Inactive",
        note: "Replacement coverage",
        createdAt: "2026-12-15T23:30:00.000Z",
      }),
    ],
  },
];

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <ManagerAssignmentHistory />
    </QueryClientProvider>,
  );
  return { ...utils, client };
}

function desktopTable(): HTMLElement {
  return screen.getByRole("table", {
    name: "Department assignment history",
  });
}

describe("ManagerAssignmentHistory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.pathname = "/manager/assignments/history";
    nav.state.search = "";
    mocks.getDepartmentAssignmentHistory.mockResolvedValue(BUNDLES);
  });

  it("shows a loading state while history loads", () => {
    mocks.getDepartmentAssignmentHistory.mockReturnValueOnce(
      new Promise(() => {}),
    );
    renderView();
    expect(
      screen.getByRole("status", { name: "Loading assignment history" }),
    ).toBeInTheDocument();
  });

  it("shows an error state with retry when history fails to load", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentAssignmentHistory
      .mockRejectedValueOnce(new Error("History service down"))
      .mockResolvedValueOnce(BUNDLES);
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load assignment history");
    expect(alert).toHaveTextContent("History service down");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("renders assignment-only history rows with the required columns", async () => {
    renderView();
    const table = await screen.findByRole("table", {
      name: "Department assignment history",
    });

    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Ticket Number",
      "Previous Agent",
      "New Agent",
      "Assigned By",
      "Assignment Note",
      "Assignment Date",
    ]);

    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole("cell")
          .map((cell) => cell.textContent?.trim()),
      ),
    ).toEqual([
      [
        "SD-1002",
        "Unassigned",
        "Rita Inactive",
        "Morgan Manager",
        "Replacement coverage",
        "Dec 15, 2026, 11:30 PM",
      ],
      [
        "SD-1001",
        "Grace Hopper",
        "Alan Turing",
        "Jordan Lead",
        "Load balancing",
        "Dec 13, 2026, 10:00 AM",
      ],
      [
        "SD-1001",
        "Unassigned",
        "Grace Hopper",
        "Morgan Manager",
        "Initial assignment",
        "Dec 11, 2026, 10:00 AM",
      ],
    ]);
    expect(
      within(rows[0]).getByRole("link", { name: "SD-1002" }),
    ).toHaveAttribute("href", "/manager/tickets?ticket=2");
    expect(within(table).queryByText("PRIORITY_CHANGED")).not.toBeInTheDocument();
  });

  it("renders the empty state when no assignment actions exist", async () => {
    mocks.getDepartmentAssignmentHistory.mockResolvedValueOnce([
      {
        ticket: ticket(1),
        history: [
          history(2, 1, {
            actionType: "CREATED",
            fieldName: null,
            oldValue: null,
            newValue: null,
            note: null,
          }),
        ],
      },
    ]);
    renderView();

    expect(
      await screen.findByText("No assignment history yet"),
    ).toBeInTheDocument();
  });

  it("filters by ticket number, agent, assigned by and date range through the URL", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table", {
      name: "Department assignment history",
    });

    await user.type(screen.getByLabelText("Ticket number"), "1002");
    await waitFor(() =>
      expect(
        within(desktopTable()).getAllByRole("row").slice(1),
      ).toHaveLength(1),
    );
    expect(new URLSearchParams(nav.state.search).get("ticketNumber")).toBe(
      "1002",
    );

    await user.clear(screen.getByLabelText("Ticket number"));
    await user.type(screen.getByLabelText("Agent"), "Grace Hopper");
    await waitFor(() =>
      expect(
        within(desktopTable()).getAllByRole("row").slice(1),
      ).toHaveLength(2),
    );

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await user.selectOptions(screen.getByLabelText("Assigned By"), "10");
    await waitFor(() =>
      expect(
        within(desktopTable()).getAllByRole("row").slice(1),
      ).toHaveLength(1),
    );
    expect(new URLSearchParams(nav.state.search).get("assignedById")).toBe(
      "10",
    );

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-13" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-13" },
    });
    await waitFor(() =>
      expect(
        within(desktopTable()).getAllByRole("row").slice(1),
      ).toHaveLength(1),
    );
    expect(new URLSearchParams(nav.state.search).get("dateFrom")).toBe(
      "2026-12-13",
    );
    expect(new URLSearchParams(nav.state.search).get("dateTo")).toBe(
      "2026-12-13",
    );
  });

  it("sorts by date and ticket number and paginates results", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table", {
      name: "Department assignment history",
    });

    await user.click(
      within(desktopTable()).getByRole("button", {
        name: "Assignment Date",
      }),
    );
    await waitFor(() =>
      expect(
        within(desktopTable()).getAllByRole("row")[1].textContent,
      ).toContain("SD-1001"),
    );
    expect(new URLSearchParams(nav.state.search).get("direction")).toBe("ASC");

    await user.click(
      within(desktopTable()).getByRole("button", { name: "Ticket Number" }),
    );
    expect(new URLSearchParams(nav.state.search).get("sortBy")).toBe(
      "ticketNumber",
    );
  });

  it("paginates results, resets to page 1 on filter change, and clamps out-of-range pages", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentAssignmentHistory.mockResolvedValueOnce([
      {
        ticket: ticket(1),
        history: Array.from({ length: 12 }, (_, index) =>
          history(index + 1, 1, {
            oldValue: "Unassigned",
            newValue: `Agent ${index + 1}`,
            createdAt: `2026-12-${String(index + 1).padStart(2, "0")}T10:00:00.000Z`,
          }),
        ),
      },
    ]);
    renderView();
    await screen.findByRole("table", {
      name: "Department assignment history",
    });
    expect(within(desktopTable()).getAllByRole("row").slice(1)).toHaveLength(
      10,
    );
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument(),
    );
    expect(new URLSearchParams(nav.state.search).get("page")).toBe("2");
    expect(within(desktopTable()).getAllByRole("row").slice(1)).toHaveLength(2);

    await user.type(screen.getByLabelText("Agent"), "Agent 1");
    await waitFor(() =>
      expect(new URLSearchParams(nav.state.search).get("page")).toBeNull(),
    );
    expect(new URLSearchParams(nav.state.search).get("agent")).toBe("Agent 1");
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();

    nav.replace("/manager/assignments/history?page=99");
    await waitFor(() =>
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument(),
    );
    expect(within(desktopTable()).getAllByRole("row").slice(1)).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });

  it("renders UNASSIGNED rows, System fallbacks, blank notes and invalid dates", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentAssignmentHistory.mockResolvedValueOnce([
      {
        ticket: ticket(3, { ticketNumber: "SD-1003" }),
        history: [
          history(20, 3, {
            actionType: "UNASSIGNED",
            oldValue: "Grace Hopper",
            newValue: null,
            changedById: 9,
            changedByName: "Morgan Manager",
            note: null,
            createdAt: "2026-12-16T10:00:00.000Z",
          }),
          history(21, 3, {
            actionType: "ASSIGNED",
            oldValue: "   ",
            newValue: null,
            changedById: null,
            changedByName: null,
            note: "   ",
            createdAt: "not-a-date",
          }),
        ],
      },
    ]);
    renderView();
    await screen.findByRole("table", {
      name: "Department assignment history",
    });
    expect(
      within(desktopTable())
        .getAllByRole("row")
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole("cell")
            .map((cell) => cell.textContent?.trim()),
        ),
    ).toEqual([
      [
        "SD-1003",
        "Grace Hopper",
        "Unassigned",
        "Morgan Manager",
        "No note",
        "Dec 16, 2026, 10:00 AM",
      ],
      [
        "SD-1003",
        "Unassigned",
        "Unassigned",
        "System",
        "No note",
        "—",
      ],
    ]);
    expect(
      within(screen.getByLabelText("Assigned By")).getByRole("option", {
        name: "System",
      }),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Assigned By"), "system");
    await waitFor(() =>
      expect(
        within(desktopTable()).getAllByRole("row").slice(1),
      ).toHaveLength(1),
    );
    expect(
      new URLSearchParams(nav.state.search).get("assignedById"),
    ).toBe("system");
    expect(
      within(desktopTable()).getByText("SD-1003"),
    ).toBeInTheDocument();
  });

  it("keeps the no-match state for an unknown assigner in the URL", async () => {
    nav.replace("/manager/assignments/history?assignedById=999");
    renderView();
    expect(
      await screen.findByText("No assignment history matches your filters"),
    ).toBeInTheDocument();
    expect(screen.getByText("Assigned by: 999")).toBeInTheDocument();
  });

  it("shows a filtered empty state and clears filters", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    await user.type(screen.getByLabelText("Ticket number"), "9999");
    expect(
      await screen.findByText("No assignment history matches your filters"),
    ).toBeInTheDocument();

    await user.click(
      screen.getAllByRole("button", { name: "Clear filters" })[0],
    );
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
