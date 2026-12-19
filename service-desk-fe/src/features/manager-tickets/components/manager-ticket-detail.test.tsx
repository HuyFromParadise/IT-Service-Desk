import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TicketHistoryResponse, TicketResponse } from "@/types/api";
import { ManagerTicketDetail } from "./manager-ticket-detail";

const mocks = vi.hoisted(() => ({
  getTicket: vi.fn(),
  getTicketHistory: vi.fn(),
}));

vi.mock("@/features/ticket-detail/api", () => ({
  getTicket: mocks.getTicket,
  getTicketHistory: mocks.getTicketHistory,
}));

const TICKET: TicketResponse = {
  id: 10,
  ticketNumber: "SD-1010",
  title: "VPN disconnects every few minutes",
  description: "Remote users lose connectivity repeatedly.",
  categoryId: 1,
  categoryName: "Network",
  priority: "HIGH",
  status: "IN_PROGRESS",
  createdById: 7,
  createdByName: "Ada Lovelace",
  assignedToId: 11,
  assignedToName: "Grace Hopper",
  departmentId: 2,
  departmentName: "Network Administration",
  resolutionNote: null,
  slaDueAt: "2026-12-20T10:00:00.000Z",
  slaStatus: "AT_RISK",
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-18T09:00:00.000Z",
  resolvedAt: null,
  closedAt: null,
};

const HISTORY: TicketHistoryResponse[] = [
  {
    id: 1,
    ticketId: 10,
    changedById: 9,
    changedByName: "Morgan Manager",
    actionType: "PRIORITY_CHANGED",
    fieldName: "priority",
    oldValue: "MEDIUM",
    newValue: "HIGH",
    note: "Customer impact is severe",
    createdAt: "2026-12-18T08:00:00.000Z",
  },
  {
    id: 2,
    ticketId: 10,
    changedById: 7,
    changedByName: "Ada Lovelace",
    actionType: "CREATED",
    fieldName: null,
    oldValue: null,
    newValue: null,
    note: null,
    createdAt: "2026-12-17T10:00:00.000Z",
  },
];

function renderDetail(ticketId = 10) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ManagerTicketDetail ticketId={ticketId} />
    </QueryClientProvider>,
  );
}

describe("ManagerTicketDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTicket.mockResolvedValue(TICKET);
    mocks.getTicketHistory.mockResolvedValue(HISTORY);
  });

  it("shows a loading state", () => {
    mocks.getTicket.mockReturnValue(new Promise(() => {}));
    mocks.getTicketHistory.mockReturnValue(new Promise(() => {}));
    renderDetail();

    expect(
      screen.getByRole("status", { name: "Loading ticket details" }),
    ).toBeInTheDocument();
  });

  it("renders ticket details and its history timeline", async () => {
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1, name: "SD-1010" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("VPN disconnects every few minutes"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Remote users lose connectivity repeatedly."),
    ).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.getByText("At Risk")).toBeInTheDocument();
    expect(screen.getAllByText("Ada Lovelace").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Grace Hopper")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to department tickets" })).toHaveAttribute(
      "href",
      "/manager/tickets",
    );

    const history = await screen.findByRole("region", {
      name: "Ticket History",
    });
    expect(within(history).getByText("Priority Changed")).toBeInTheDocument();
    expect(
      within(history).getByText(/Customer impact is severe/),
    ).toBeInTheDocument();
    expect(within(history).getByText(/Morgan Manager/)).toBeInTheDocument();
    expect(within(history).getByText("Created")).toBeInTheDocument();
  });

  it("shows a history empty state", async () => {
    mocks.getTicketHistory.mockResolvedValue([]);
    renderDetail();

    await screen.findByRole("heading", { level: 1, name: "SD-1010" });
    expect(
      await screen.findByText("No history recorded yet"),
    ).toBeInTheDocument();
  });

  it("shows an error state and retries loading", async () => {
    const user = userEvent.setup();
    mocks.getTicket
      .mockRejectedValueOnce(new Error("Ticket unavailable"))
      .mockResolvedValue(TICKET);
    mocks.getTicketHistory.mockResolvedValue(HISTORY);
    renderDetail();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load ticket");
    expect(alert).toHaveTextContent("Ticket unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { level: 1, name: "SD-1010" });
    expect(mocks.getTicket).toHaveBeenCalledTimes(2);
  });
});
