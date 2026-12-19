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
  TicketResponse,
  UserDetailResponse,
} from "@/types/api";
import { ManagerDepartmentTickets } from "./manager-department-tickets";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = {
    pathname: "/manager/tickets",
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
  getDepartmentTickets: vi.fn(),
  getDepartmentAgentRoster: vi.fn(),
  assignDepartmentTicket: vi.fn(),
  changeDepartmentTicketPriority: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getDepartmentTickets: mocks.getDepartmentTickets,
  getDepartmentAgentRoster: mocks.getDepartmentAgentRoster,
  assignDepartmentTicket: mocks.assignDepartmentTicket,
  changeDepartmentTicketPriority: mocks.changeDepartmentTicketPriority,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
const STATUSES = [
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "WAITING_FOR_EMPLOYEE",
  "RESOLVED",
  "CLOSED",
  "CANCELLED",
] as const;

function ticket(
  id: number,
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Issue ${id}`,
    description: `Details for issue ${id}`,
    categoryId: 1,
    categoryName: "Network",
    priority: PRIORITIES[id % PRIORITIES.length],
    status: STATUSES[id % STATUSES.length],
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 2,
    departmentName: "Network Administration",
    resolutionNote: null,
    slaDueAt: "2099-01-01T00:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: `2026-12-${String(id).padStart(2, "0")}T10:00:00.000Z`,
    updatedAt: `2026-12-${String(id).padStart(2, "0")}T12:00:00.000Z`,
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, {
    status: "NEW",
    priority: "HIGH",
    assignedToId: null,
    assignedToName: null,
    categoryId: 2,
    categoryName: "Hardware",
    createdById: 8,
    createdByName: "Bob Builder",
    slaStatus: "BREACHED",
  }),
  ticket(2, {
    status: "OPEN",
    priority: "MEDIUM",
    slaStatus: "AT_RISK",
  }),
  ticket(3, {
    status: "IN_PROGRESS",
    priority: "LOW",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket(4, {
    status: "WAITING_FOR_EMPLOYEE",
    priority: "CRITICAL",
    slaStatus: "AT_RISK",
    categoryId: 2,
    categoryName: "Hardware",
    createdById: 8,
    createdByName: "Bob Builder",
  }),
  ticket(5, {
    status: "RESOLVED",
    priority: "MEDIUM",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    slaStatus: "BREACHED",
  }),
  ticket(6, {
    status: "CLOSED",
    priority: "HIGH",
    slaStatus: "BREACHED",
  }),
  ticket(7, {
    status: "CANCELLED",
    priority: "LOW",
    assignedToId: null,
    assignedToName: null,
    categoryId: 2,
    categoryName: "Hardware",
    slaStatus: null,
    slaDueAt: null,
  }),
  ticket(8, {
    status: "NEW",
    priority: "HIGH",
    assignedToId: null,
    assignedToName: null,
    slaStatus: "BREACHED",
    categoryId: 2,
    categoryName: "Hardware",
    createdById: 8,
    createdByName: "Bob Builder",
  }),
  ticket(9, {
    status: "OPEN",
    priority: "MEDIUM",
    slaDueAt: "2020-01-01T00:00:00.000Z",
  }),
  ticket(10, {
    status: "IN_PROGRESS",
    priority: "LOW",
    assignedToId: 12,
    assignedToName: "Alan Turing",
  }),
  ticket(11, {
    status: "WAITING_FOR_EMPLOYEE",
    priority: "CRITICAL",
    assignedToId: 12,
    assignedToName: "Alan Turing",
    categoryId: 2,
    categoryName: "Hardware",
    createdById: 8,
    createdByName: "Bob Builder",
  }),
  ticket(12, {
    status: "NEW",
    priority: "HIGH",
  }),
];

const AGENTS: UserDetailResponse[] = [
  {
    id: 11,
    fullName: "Grace Hopper",
    email: "grace@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Network Administration",
    roles: ["ROLE_AGENT"],
  },
  {
    id: 12,
    fullName: "Alan Turing",
    email: "alan@company.com",
    status: "ACTIVE",
    departmentId: 2,
    departmentName: "Network Administration",
    roles: ["ROLE_AGENT"],
  },
];

function renderView() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <ManagerDepartmentTickets />
    </QueryClientProvider>,
  );
  return { ...utils, client };
}

function desktopTable(): HTMLElement {
  return screen.getByRole("table");
}

function rowNumbers(): string[] {
  return within(desktopTable())
    .getAllByRole("row")
    .slice(1)
    .map(
      (row) =>
        within(row).getAllByRole("cell")[0]?.textContent?.trim() ?? "",
    );
}

function rowFor(ticketNumber: string): HTMLElement {
  const link = within(desktopTable()).getByRole("link", {
    name: ticketNumber,
  });
  return link.closest("tr") as HTMLElement;
}

function cardValue(region: HTMLElement, title: string): string {
  const heading = within(region).getByText(title);
  const card = heading.closest('[data-slot="card"]');
  if (!card) throw new Error(`Card not found for ${title}`);
  const value = card.querySelector("p");
  return value?.textContent?.trim() ?? "";
}

describe("ManagerDepartmentTickets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.search = "";
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
    mocks.assignDepartmentTicket.mockImplementation(
      (ticketId: number, agentId: number) => {
        const agent = AGENTS.find((item) => item.id === agentId);
        return Promise.resolve(
          TICKETS.find((item) => item.id === ticketId)
            ? {
                ...(TICKETS.find((item) => item.id === ticketId) as TicketResponse),
                assignedToId: agentId,
                assignedToName: agent?.fullName ?? null,
              }
            : ticket(ticketId),
        );
      },
    );
    mocks.changeDepartmentTicketPriority.mockImplementation(
      (ticketId: number, priority: TicketResponse["priority"]) =>
        Promise.resolve({ ...ticket(ticketId), priority }),
    );
  });

  it("shows a loading state", () => {
    mocks.getDepartmentTickets.mockReturnValue(new Promise(() => {}));
    renderView();

    expect(
      screen.getByRole("status", { name: "Loading department tickets" }),
    ).toBeInTheDocument();
  });

  it("renders the eight MGR-02 summary cards", async () => {
    renderView();
    const summary = await screen.findByRole("region", {
      name: "Department ticket summary",
    });

    expect(cardValue(summary, "Total Tickets")).toBe("12");
    expect(cardValue(summary, "New")).toBe("3");
    expect(cardValue(summary, "Unassigned")).toBe("2");
    expect(cardValue(summary, "In Progress")).toBe("2");
    expect(cardValue(summary, "Waiting for Employee")).toBe("2");
    expect(cardValue(summary, "Resolved")).toBe("1");
    expect(cardValue(summary, "Closed")).toBe("1");
    expect(cardValue(summary, "Overdue")).toBe("3");
  });

  it("renders the MGR-02 table columns and manager row actions", async () => {
    renderView();
    const table = await screen.findByRole("table");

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
      "Created By",
      "Assigned Agent",
      "SLA Status",
      "Created At",
      "Updated At",
      "Actions",
    ]);

    expect(rowNumbers().slice(0, 2)).toEqual(["SD-1012", "SD-1011"]);
    expect(within(rowFor("SD-1012")).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(rowFor("SD-1012")).getByText("Grace Hopper")).toBeInTheDocument();
    expect(
      within(rowFor("SD-1012")).getByRole("link", {
        name: "View details for SD-1012",
      }),
    ).toHaveAttribute("href", "/manager/tickets?ticket=12");
    expect(
      within(rowFor("SD-1012")).getByRole("link", {
        name: "View history for SD-1012",
      }),
    ).toHaveAttribute("href", "/manager/tickets?ticket=12&section=history");
    expect(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Reassign agent for SD-1012",
      }),
    ).toBeInTheDocument();
    expect(
      within(rowFor("SD-1008")).getByRole("button", {
        name: "Assign agent for SD-1008",
      }),
    ).toBeInTheDocument();
    expect(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Change priority for SD-1012",
      }),
    ).toBeInTheDocument();
  });

  it("combines every filter through the URL", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    const ticketNumber = screen.getByLabelText("Ticket number");
    fireEvent.change(ticketNumber, { target: { value: "1009" } });
    fireEvent.blur(ticketNumber);
    const keyword = screen.getByLabelText("Keyword");
    fireEvent.change(keyword, { target: { value: "Issue 9" } });
    fireEvent.blur(keyword);

    await user.selectOptions(screen.getByLabelText("Status"), "OPEN");
    await user.selectOptions(screen.getByLabelText("Priority"), "MEDIUM");
    await user.selectOptions(
      screen.getByLabelText("Category"),
      "Network",
    );
    await user.selectOptions(screen.getByLabelText("Assigned agent"), "11");
    await user.selectOptions(screen.getByLabelText("Created by"), "7");
    await user.selectOptions(screen.getByLabelText("SLA status"), "ON_TRACK");
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-09" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-09" },
    });

    await waitFor(() => expect(rowNumbers()).toEqual(["SD-1009"]));
    const params = new URLSearchParams(nav.state.search);
    expect(params.get("ticketNumber")).toBe("1009");
    expect(params.get("keyword")).toBe("Issue 9");
    expect(params.get("status")).toBe("OPEN");
    expect(params.get("priority")).toBe("MEDIUM");
    expect(params.get("categoryId")).toBe("1");
    expect(params.get("assignedToId")).toBe("11");
    expect(params.get("createdById")).toBe("7");
    expect(params.get("slaStatus")).toBe("ON_TRACK");
    expect(params.get("createdFrom")).toBe("2026-12-09");
    expect(params.get("createdTo")).toBe("2026-12-09");
  });

  it("resets to page 1 when a filter changes from a later page", async () => {
    const user = userEvent.setup();
    nav.state.search = "?page=2";
    renderView();
    await screen.findByRole("table");
    expect(rowNumbers()).toEqual(["SD-1002", "SD-1001"]);

    await user.selectOptions(screen.getByLabelText("Status"), "NEW");

    await waitFor(() => expect(rowNumbers()).toEqual([
      "SD-1012",
      "SD-1008",
      "SD-1001",
    ]));
    const params = new URLSearchParams(nav.state.search);
    expect(params.get("page")).toBeNull();
    expect(params.get("status")).toBe("NEW");
    expect(screen.getByText("Showing 1–3 of 3")).toBeInTheDocument();
  });

  it("paginates and sorts the department table through the URL", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");
    expect(rowNumbers()).toHaveLength(10);

    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(rowNumbers()).toEqual(["SD-1002", "SD-1001"]));
    expect(nav.state.search).toContain("page=2");

    await user.click(screen.getByRole("button", { name: /Priority/ }));
    await waitFor(() =>
      expect(nav.state.search).toContain("sortBy=priority&direction=ASC"),
    );
    const params = new URLSearchParams(nav.state.search);
    expect(params.get("page")).toBeNull();
    expect(rowNumbers()[0]).toBe("SD-1004");
  });

  it("omits assign and priority actions on terminal tickets", async () => {
    renderView();
    await screen.findByRole("table");

    for (const ticketNumber of ["SD-1006", "SD-1007"]) {
      const row = rowFor(ticketNumber);
      expect(
        within(row).getByRole("link", {
          name: `View details for ${ticketNumber}`,
        }),
      ).toBeInTheDocument();
      expect(
        within(row).getByRole("link", {
          name: `View history for ${ticketNumber}`,
        }),
      ).toBeInTheDocument();
      expect(
        within(row).queryByRole("button", { name: /Assign agent|Reassign agent/ }),
      ).not.toBeInTheDocument();
      expect(
        within(row).queryByRole("button", {
          name: `Change priority for ${ticketNumber}`,
        }),
      ).not.toBeInTheDocument();
    }
  });

  it("reassigns a ticket through the assign agent dialog", async () => {
    const user = userEvent.setup();
    renderView();
    await screen.findByRole("table");

    await user.click(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Reassign agent for SD-1012",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Reassign SD-1012" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(mocks.getDepartmentAgentRoster).toHaveBeenCalledWith(2),
    );

    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Alan Turing" }),
    );
    await user.type(
      within(dialog).getByLabelText("Assignment Note"),
      "Rebalance workload",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Reassign Agent" }),
    );

    await waitFor(() =>
      expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
        12,
        12,
        "Rebalance workload",
      ),
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "Ticket SD-1012 reassigned to Alan Turing",
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("invalidates department and ticket detail caches after assignment", async () => {
    const user = userEvent.setup();
    const { client } = renderView();
    await screen.findByRole("table");
    const invalidate = vi.spyOn(client, "invalidateQueries");

    await user.click(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Reassign agent for SD-1012",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Alan Turing" }),
    );
    await user.type(
      within(dialog).getByLabelText("Assignment Note"),
      "Rebalance workload",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Reassign Agent" }),
    );

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ["tickets", "manager", "department"],
      }),
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["manager", "department-agent-roster"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["tickets", "manager", "assignment-history"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["ticket-detail", 12],
    });
  });

  it("applies priority changes optimistically before the request resolves", async () => {
    const user = userEvent.setup();
    let resolvePriority!: (value: TicketResponse) => void;
    mocks.changeDepartmentTicketPriority.mockReturnValueOnce(
      new Promise<TicketResponse>((resolve) => {
        resolvePriority = resolve;
      }),
    );
    renderView();
    await screen.findByRole("table");
    expect(within(rowFor("SD-1012")).getByText("High")).toBeInTheDocument();

    await user.click(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Change priority for SD-1012",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", {
        name: "Change priority for SD-1012",
      }),
    ).toBeInTheDocument();

    await user.selectOptions(
      within(dialog).getByLabelText("New priority"),
      "CRITICAL",
    );
    const confirm = within(dialog).getByRole("button", {
      name: "Confirm Priority Change",
    });
    expect(confirm).toBeDisabled();
    await user.type(
      within(dialog).getByLabelText("Audit note"),
      "Customer impact is severe",
    );
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    // Optimistic table update while the PATCH is still in flight.
    await waitFor(() =>
      expect(within(rowFor("SD-1012")).getByText("Critical")).toBeInTheDocument(),
    );
    expect(mocks.changeDepartmentTicketPriority).toHaveBeenCalledWith(
      12,
      "CRITICAL",
      "Customer impact is severe",
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    resolvePriority({ ...ticket(12), priority: "CRITICAL" });
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "Priority for SD-1012 changed to Critical",
      ),
    );
  });

  it("invalidates department and ticket detail caches after a priority change", async () => {
    const user = userEvent.setup();
    const { client } = renderView();
    await screen.findByRole("table");
    const invalidate = vi.spyOn(client, "invalidateQueries");

    await user.click(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Change priority for SD-1012",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(
      within(dialog).getByLabelText("New priority"),
      "CRITICAL",
    );
    await user.type(
      within(dialog).getByLabelText("Audit note"),
      "Customer impact is severe",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Priority Change" }),
    );

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: ["tickets", "manager", "department"],
      }),
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["ticket-detail", 12],
    });
  });

  it("rolls back an optimistic priority change and reports the error", async () => {
    const user = userEvent.setup();
    let rejectPriority!: (reason: Error) => void;
    mocks.changeDepartmentTicketPriority.mockReturnValueOnce(
      new Promise<TicketResponse>((_resolve, reject) => {
        rejectPriority = reject;
      }),
    );
    renderView();
    await screen.findByRole("table");

    await user.click(
      within(rowFor("SD-1012")).getByRole("button", {
        name: "Change priority for SD-1012",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(
      within(dialog).getByLabelText("New priority"),
      "LOW",
    );
    await user.type(within(dialog).getByLabelText("Audit note"), "Re-triage");
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Priority Change" }),
    );

    await waitFor(() =>
      expect(within(rowFor("SD-1012")).getByText("Low")).toBeInTheDocument(),
    );

    rejectPriority(new Error("Priority could not be updated"));
    await waitFor(() =>
      expect(within(rowFor("SD-1012")).getByText("High")).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Priority could not be updated",
      ),
    );
  });

  it("shows an error state and retries loading", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentTickets
      .mockRejectedValueOnce(new Error("Department access denied"))
      .mockResolvedValue(TICKETS);
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load department tickets");
    expect(alert).toHaveTextContent("Department access denied");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("table");
    expect(mocks.getDepartmentTickets).toHaveBeenCalledTimes(2);
  });

  it("shows an empty state when the department has no tickets", async () => {
    mocks.getDepartmentTickets.mockResolvedValue([]);
    renderView();

    expect(
      await screen.findByText("No department tickets yet"),
    ).toBeInTheDocument();
  });

  it("shows a filtered empty state with a clear action", async () => {
    const user = userEvent.setup();
    nav.state.search = "?status=CLOSED&priority=LOW";
    renderView();

    expect(
      await screen.findByText("No tickets match your filters"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(nav.state.search).toBe(""));
    await screen.findByRole("table");
  });
});
