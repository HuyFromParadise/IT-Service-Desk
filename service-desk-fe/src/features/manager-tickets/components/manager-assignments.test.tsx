import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TicketResponse, UserDetailResponse } from "@/types/api";
import { ManagerAssignments } from "./manager-assignments";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { pathname: "/manager/assignments", search: "" };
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
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getDepartmentTickets: mocks.getDepartmentTickets,
  getDepartmentAgentRoster: mocks.getDepartmentAgentRoster,
  assignDepartmentTicket: mocks.assignDepartmentTicket,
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
    title: `Issue ${id}`,
    description: `Details for issue ${id}`,
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "NEW",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: null,
    assignedToName: null,
    departmentId: 2,
    departmentName: "Network Administration",
    resolutionNote: null,
    slaDueAt: "2099-01-01T00:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const TICKETS: TicketResponse[] = [
  ticket(1, { status: "NEW", assignedToId: null, assignedToName: null }),
  ticket(2, {
    status: "OPEN",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
  }),
  ticket(3, { status: "IN_PROGRESS", assignedToId: 12, assignedToName: "Alan Turing" }),
  ticket(4, { status: "RESOLVED" }),
  ticket(5, { status: "CLOSED" }),
  ticket(6, { status: "CANCELLED" }),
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
      <ManagerAssignments />
    </QueryClientProvider>,
  );
  return { ...utils, client };
}

describe("ManagerAssignments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.pathname = "/manager/assignments";
    nav.state.search = "";
    mocks.getDepartmentTickets.mockResolvedValue(TICKETS);
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
    mocks.assignDepartmentTicket.mockImplementation(
      (ticketId: number, agentId: number) => {
        const agent = AGENTS.find((item) => item.id === agentId);
        const existing = TICKETS.find((item) => item.id === ticketId)!;
        return Promise.resolve({
          ...existing,
          status: "OPEN" as const,
          assignedToId: agentId,
          assignedToName: agent?.fullName ?? null,
        });
      },
    );
  });

  it("shows a loading state while department tickets load", () => {
    mocks.getDepartmentTickets.mockReturnValueOnce(new Promise(() => {}));
    renderView();
    expect(
      screen.getByRole("status", { name: "Loading department tickets" }),
    ).toBeInTheDocument();
  });

  it("shows an error state with retry when tickets fail to load", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentTickets
      .mockRejectedValueOnce(new Error("Backend unavailable"))
      .mockResolvedValueOnce(TICKETS);
    renderView();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load department tickets");
    expect(alert).toHaveTextContent("Backend unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("shows an empty state when no active tickets need assignment", async () => {
    mocks.getDepartmentTickets.mockResolvedValueOnce([
      ticket(4, { status: "RESOLVED" }),
      ticket(5, { status: "CLOSED" }),
      ticket(6, { status: "CANCELLED" }),
    ]);
    renderView();

    expect(
      await screen.findByText("No active tickets to assign"),
    ).toBeInTheDocument();
  });

  it("lists only active tickets with assign and reassign actions", async () => {
    renderView();
    const table = await screen.findByRole("table", {
      name: "Tickets available for assignment",
    });

    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent?.trim()),
    ).toEqual([
      "Ticket Number",
      "Subject",
      "Priority",
      "Status",
      "Category",
      "Assigned Agent",
      "Actions",
    ]);

    const rows = within(table).getAllByRole("row").slice(1);
    expect(
      rows.map((row) => within(row).getAllByRole("cell")[0]?.textContent?.trim()),
    ).toEqual(["SD-1001", "SD-1002", "SD-1003"]);
    expect(
      within(table).getByRole("button", { name: "Assign ticket SD-1001" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("button", { name: "Reassign ticket SD-1002" }),
    ).toBeInTheDocument();
    expect(
      within(table).queryByText("SD-1004"),
    ).not.toBeInTheDocument();
  });

  it("assigns a ticket through the shared dialog with a required note", async () => {
    const user = userEvent.setup();
    const { client } = renderView();
    const invalidate = vi.spyOn(client, "invalidateQueries");

    const table = await screen.findByRole("table", {
      name: "Tickets available for assignment",
    });
    await user.click(
      within(table).getByRole("button", { name: "Assign ticket SD-1001" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Assign SD-1001" }),
    ).toBeInTheDocument();

    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Grace Hopper" }),
    );
    await user.type(
      within(dialog).getByLabelText("Assignment Note"),
      "  Network specialist  ",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Assign Agent" }),
    );

    expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
      1,
      11,
      "Network specialist",
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Ticket SD-1001 assigned to Grace Hopper",
    );
    await vi.waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["dashboard", "manager"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["tickets", "manager", "department"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["manager", "department-agent-roster"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["tickets", "manager", "assignment-history"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["ticket-detail", 1],
    });
  });

  it("reassigns an assigned ticket through the same dialog", async () => {
    const user = userEvent.setup();
    renderView();

    const table = await screen.findByRole("table", {
      name: "Tickets available for assignment",
    });
    await user.click(
      within(table).getByRole("button", { name: "Reassign ticket SD-1002" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Reassign SD-1002" }),
    ).toBeInTheDocument();
    const current = await within(dialog).findByRole("radio", {
      name: "Select Grace Hopper",
    });
    expect(current).toBeDisabled();

    await user.click(
      within(dialog).getByRole("radio", { name: "Select Alan Turing" }),
    );
    await user.type(
      within(dialog).getByLabelText("Assignment Note"),
      "Shift queue",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Reassign Agent" }),
    );

    expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
      2,
      12,
      "Shift queue",
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Ticket SD-1002 reassigned to Alan Turing",
    );
  });
});
