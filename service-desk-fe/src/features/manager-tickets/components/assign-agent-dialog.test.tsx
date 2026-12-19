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
import type { TicketResponse, UserDetailResponse } from "@/types/api";
import { AssignAgentDialog } from "./assign-agent-dialog";

const mocks = vi.hoisted(() => ({
  getDepartmentAgentRoster: vi.fn(),
  assignDepartmentTicket: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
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
    ticketNumber: `SD-10${String(id).padStart(2, "0")}`,
    title: "VPN disconnects every few minutes",
    description: "Remote users lose connectivity repeatedly.",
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
    slaDueAt: "2026-12-20T10:00:00.000Z",
    slaStatus: "ON_TRACK",
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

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
  {
    id: 13,
    fullName: "Rita Inactive",
    email: "rita@company.com",
    status: "INACTIVE",
    departmentId: 2,
    departmentName: "Network Administration",
    roles: ["ROLE_AGENT"],
  },
];

const DEPARTMENT_TICKETS: TicketResponse[] = [
  ticket(1, {
    status: "OPEN",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    categoryName: "Network",
  }),
  ticket(2, {
    status: "RESOLVED",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    categoryName: "Hardware",
  }),
  ...Array.from({ length: 5 }, (_, index) =>
    ticket(100 + index, {
      status: "IN_PROGRESS",
      assignedToId: 12,
      assignedToName: "Alan Turing",
      categoryName: index === 0 ? "Hardware" : "Network",
    }),
  ),
];

const UPDATED = ticket(10, {
  status: "OPEN",
  assignedToId: 11,
  assignedToName: "Grace Hopper",
});

function renderDialog(
  options: {
    ticket?: TicketResponse;
    tickets?: TicketResponse[];
    onAssigned?: (updated: TicketResponse) => void;
  } = {},
) {
  const onClose = vi.fn();
  const onAssigned = options.onAssigned ?? vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <AssignAgentDialog
        ticket={options.ticket ?? ticket(10)}
        departmentTickets={options.tickets ?? DEPARTMENT_TICKETS}
        onClose={onClose}
        onAssigned={onAssigned}
      />
    </QueryClientProvider>,
  );
  return { ...utils, onClose, onAssigned, client };
}

describe("AssignAgentDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getDepartmentAgentRoster.mockResolvedValue(AGENTS);
    mocks.assignDepartmentTicket.mockResolvedValue(UPDATED);
  });

  it("shows loading, error and empty states for the agent roster", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentAgentRoster.mockReturnValueOnce(new Promise(() => {}));
    const first = renderDialog();
    expect(
      screen.getByRole("status", { name: "Loading agents" }),
    ).toBeInTheDocument();
    first.unmount();

    mocks.getDepartmentAgentRoster
      .mockRejectedValueOnce(new Error("Roster unavailable"))
      .mockResolvedValueOnce([]);
    renderDialog();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load department agents");
    expect(alert).toHaveTextContent("Roster unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No agents available")).toBeInTheDocument();
  });

  it("keeps Cancel available while loading, on error, when empty, and without a department", async () => {
    const user = userEvent.setup();
    mocks.getDepartmentAgentRoster.mockReturnValueOnce(new Promise(() => {}));
    const loadingView = renderDialog();
    expect(screen.getByRole("status", { name: "Loading agents" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(loadingView.onClose).toHaveBeenCalledTimes(1);
    loadingView.unmount();

    mocks.getDepartmentAgentRoster
      .mockRejectedValueOnce(new Error("Roster unavailable"))
      .mockResolvedValueOnce([]);
    const errorView = renderDialog();
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(errorView.onClose).toHaveBeenCalledTimes(1);
    errorView.unmount();

    const emptyView = renderDialog();
    expect(await screen.findByText("No agents available")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(emptyView.onClose).toHaveBeenCalledTimes(1);
    emptyView.unmount();

    const noDepartmentView = renderDialog({
      ticket: ticket(10, {
        departmentId: null,
        departmentName: null,
      }),
    });
    expect(
      await screen.findByText(
        "This ticket has no department assigned, so no agents can be selected.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(noDepartmentView.onClose).toHaveBeenCalledTimes(1);
  });

  it("renders the full ticket summary and agent workload details", async () => {
    renderDialog();

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Assign SD-1010" }),
    ).toBeInTheDocument();
    for (const label of [
      "Ticket Number",
      "Subject",
      "Description",
      "Category",
      "Priority",
      "Created By",
      "Department",
      "Current Status",
    ]) {
      expect(within(dialog).getByText(label)).toBeInTheDocument();
    }
    expect(
      within(dialog).getByText("VPN disconnects every few minutes"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Remote users lose connectivity repeatedly."),
    ).toBeInTheDocument();

    await screen.findByText("Grace Hopper");
    const graceRadio = await within(dialog).findByRole("radio", {
      name: "Select Grace Hopper",
    });
    const graceCard = graceRadio.closest("label") as HTMLElement;
    expect(graceCard).toHaveTextContent("Employee Code");
    expect(graceCard).toHaveTextContent("AG-0011");
    expect(graceCard).toHaveTextContent("Hardware, Network");
    expect(graceCard).toHaveTextContent("1");
    expect(graceCard).toHaveTextContent("20%");
    expect(graceCard).toHaveTextContent("Active");
    expect(
      within(graceCard).getByRole("progressbar", {
        name: "Grace Hopper workload",
      }),
    ).toHaveAttribute("aria-valuenow", "20");

    const alanCard = within(dialog)
      .getByRole("radio", { name: "Select Alan Turing" })
      .closest("label") as HTMLElement;
    expect(alanCard).toHaveTextContent("5");
    expect(alanCard).toHaveTextContent("100%");
    expect(alanCard).toHaveTextContent("High workload");

    const ritaCard = within(dialog)
      .getByRole("radio", { name: "Select Rita Inactive" })
      .closest("label") as HTMLElement;
    expect(ritaCard).toHaveTextContent("Inactive");
  });

  it("disables inactive agents so they cannot be selected", async () => {
    const user = userEvent.setup();
    renderDialog();

    const dialog = await screen.findByRole("dialog");
    const inactive = await within(dialog).findByRole("radio", {
      name: "Select Rita Inactive",
    });
    expect(inactive).toBeDisabled();

    await user.click(inactive);
    expect(inactive).not.toBeChecked();
    expect(
      within(dialog).getByRole("button", { name: "Assign Agent" }),
    ).toBeDisabled();
  });

  it("blocks selecting the currently assigned agent during reassignment", async () => {
    const user = userEvent.setup();
    const current = ticket(10, {
      assignedToId: 11,
      assignedToName: "Grace Hopper",
    });
    renderDialog({ ticket: current });

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Reassign SD-1010" }),
    ).toBeInTheDocument();
    const currentRadio = await within(dialog).findByRole("radio", {
      name: "Select Grace Hopper",
    });
    expect(currentRadio).toBeDisabled();
    expect(currentRadio.closest("label")).toHaveTextContent("Current agent");

    await user.click(currentRadio);
    expect(currentRadio).not.toBeChecked();
    expect(
      within(dialog).getByRole("button", { name: "Reassign Agent" }),
    ).toBeDisabled();
    expect(mocks.assignDepartmentTicket).not.toHaveBeenCalled();
  });

  it("shows a high-workload warning when a high-workload agent is selected", async () => {
    const user = userEvent.setup();
    renderDialog();

    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Alan Turing" }),
    );

    expect(within(dialog).getByText("High workload warning")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Alan Turing has 5 active tickets, which is at or above the high-workload threshold of 5/,
      ),
    ).toBeInTheDocument();
  });

  it("requires a non-blank assignment note before confirming", async () => {
    const user = userEvent.setup();
    renderDialog();

    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Grace Hopper" }),
    );
    const note = within(dialog).getByLabelText("Assignment Note");
    const confirm = within(dialog).getByRole("button", { name: "Assign Agent" });

    expect(confirm).toBeDisabled();
    await user.type(note, "   ");
    expect(confirm).toBeDisabled();
    await user.clear(note);
    await user.type(note, "  Network specialist for VPN issues  ");
    expect(confirm).toBeEnabled();

    await user.click(confirm);
    await waitFor(() =>
      expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
        10,
        11,
        "Network specialist for VPN issues",
      ),
    );
  });

  it("submits the assignment note, shows a success toast and notifies the parent once", async () => {
    const user = userEvent.setup();
    const onAssigned = vi.fn();
    renderDialog({ onAssigned });

    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Grace Hopper" }),
    );
    fireEvent.change(within(dialog).getByLabelText("Assignment Note"), {
      target: { value: "Assign due to network expertise" },
    });
    await user.click(
      within(dialog).getByRole("button", { name: "Assign Agent" }),
    );

    await waitFor(() =>
      expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
        10,
        11,
        "Assign due to network expertise",
      ),
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "Ticket SD-1010 assigned to Grace Hopper",
      ),
    );
    expect(onAssigned).toHaveBeenCalledWith(UPDATED);
  });

  it("reassigns through the same dialog and emits a reassignment toast", async () => {
    const user = userEvent.setup();
    const current = ticket(10, {
      assignedToId: 11,
      assignedToName: "Grace Hopper",
    });
    const updated = {
      ...current,
      assignedToId: 12,
      assignedToName: "Alan Turing",
    };
    mocks.assignDepartmentTicket.mockResolvedValueOnce(updated);
    const onAssigned = vi.fn();
    mocks.getDepartmentAgentRoster.mockResolvedValueOnce(AGENTS);
    renderDialog({ ticket: current, onAssigned });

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
      expect(mocks.assignDepartmentTicket).toHaveBeenCalledWith(
        10,
        12,
        "Rebalance workload",
      ),
    );
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        "Ticket SD-1010 reassigned to Alan Turing",
      ),
    );
    expect(onAssigned).toHaveBeenCalledWith(updated);
  });

  it("prevents duplicate submissions while the assignment is pending", async () => {
    const user = userEvent.setup();
    let resolveAssignment!: (value: TicketResponse) => void;
    mocks.assignDepartmentTicket.mockReturnValueOnce(
      new Promise<TicketResponse>((resolve) => {
        resolveAssignment = resolve;
      }),
    );
    renderDialog();

    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Grace Hopper" }),
    );
    await user.type(
      within(dialog).getByLabelText("Assignment Note"),
      "Assign to Grace",
    );
    const confirm = within(dialog).getByRole("button", { name: "Assign Agent" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Assigning..." }),
      ).toBeDisabled(),
    );
    expect(mocks.assignDepartmentTicket).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();

    resolveAssignment(UPDATED);
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
  });

  it("reports assignment errors without closing or clearing the note", async () => {
    const user = userEvent.setup();
    mocks.assignDepartmentTicket.mockRejectedValueOnce(
      new Error("Ticket was already reassigned"),
    );
    renderDialog();

    const dialog = await screen.findByRole("dialog");
    await user.click(
      await within(dialog).findByRole("radio", { name: "Select Grace Hopper" }),
    );
    await user.type(
      within(dialog).getByLabelText("Assignment Note"),
      "Assign to Grace",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Assign Agent" }),
    );

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Ticket was already reassigned",
      ),
    );
    expect(
      within(dialog).getByLabelText("Assignment Note"),
    ).toHaveValue("Assign to Grace");
    expect(
      within(dialog).getByRole("button", { name: "Assign Agent" }),
    ).toBeEnabled();
  });

  it("explains when a ticket has no department", async () => {
    renderDialog({ ticket: ticket(10, { departmentId: null }) });

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "This ticket has no department assigned",
    );
  });
});
