import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketHistoryResponse,
  TicketResponse,
} from "@/types/api";
import { AdminTicketDetail } from "./admin-ticket-detail";

const mocks = vi.hoisted(() => ({
  getTicket: vi.fn(),
  getTicketHistory: vi.fn(),
  getTicketComments: vi.fn(),
  getTicketAttachments: vi.fn(),
  downloadTicketAttachment: vi.fn(),
}));

vi.mock("@/features/ticket-detail/api", () => ({
  getTicket: mocks.getTicket,
  getTicketHistory: mocks.getTicketHistory,
  getTicketComments: mocks.getTicketComments,
  getTicketAttachments: mocks.getTicketAttachments,
  downloadTicketAttachment: mocks.downloadTicketAttachment,
}));

const TICKET: TicketResponse = {
  id: 2,
  ticketNumber: "SD-1002",
  title: "VPN keeps disconnecting",
  description: "The VPN drops every few minutes.",
  categoryId: 2,
  categoryName: "Network",
  priority: "HIGH",
  status: "IN_PROGRESS",
  createdById: 7,
  createdByName: "Bob Builder",
  assignedToId: 11,
  assignedToName: "Grace Hopper",
  departmentId: 2,
  departmentName: "Finance",
  resolutionNote: null,
  slaDueAt: "2026-12-25T10:00:00.000Z",
  slaStatus: "AT_RISK",
  createdAt: "2026-12-18T10:00:00.000Z",
  updatedAt: "2026-12-19T11:00:00.000Z",
  resolvedAt: null,
  closedAt: null,
};

const HISTORY: TicketHistoryResponse[] = [
  {
    id: 10,
    ticketId: 2,
    changedById: 11,
    changedByName: "Grace Hopper",
    actionType: "STATUS_CHANGED",
    fieldName: "status",
    oldValue: "OPEN",
    newValue: "IN_PROGRESS",
    note: "Investigating",
    createdAt: "2026-12-19T11:00:00.000Z",
  },
];

const COMMENTS: CommentResponse[] = [
  {
    id: 5,
    ticketId: 2,
    userId: 11,
    authorName: "Grace Hopper",
    content: "Can you try a wired connection?",
    internal: false,
    deleted: false,
    createdAt: "2026-12-19T11:05:00.000Z",
    updatedAt: "2026-12-19T11:05:00.000Z",
  },
];

const ATTACHMENTS: AttachmentResponse[] = [
  {
    id: 9,
    ticketId: 2,
    uploadedById: 7,
    uploadedByName: "Bob Builder",
    fileName: "vpn-log.txt",
    fileType: "text/plain",
    fileSize: 2048,
    createdAt: "2026-12-18T10:05:00.000Z",
  },
];

function renderDetail(ticketId = 2, focusHistory = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminTicketDetail ticketId={ticketId} focusHistory={focusHistory} />
    </QueryClientProvider>,
  );
}

describe("AdminTicketDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTicket.mockResolvedValue(TICKET);
    mocks.getTicketHistory.mockResolvedValue(HISTORY);
    mocks.getTicketComments.mockResolvedValue(COMMENTS);
    mocks.getTicketAttachments.mockResolvedValue(ATTACHMENTS);
  });

  it("renders a read-only admin view with an audit note and no workflow actions", async () => {
    renderDetail();

    expect(await screen.findByText("SD-1002")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "VPN keeps disconnecting" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/read-only/i);
    expect(screen.getByRole("note")).toHaveTextContent(/audit/i);

    expect(screen.getByText("Finance")).toBeInTheDocument();
    expect(screen.getAllByText("Grace Hopper").length).toBeGreaterThan(0);
    expect(await screen.findByText("vpn-log.txt")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download vpn-log.txt" }),
    ).toBeInTheDocument();

    const history = await screen.findByRole("region", {
      name: "Ticket History",
    });
    expect(within(history).getByText(/Status Changed/i)).toBeInTheDocument();
    expect(within(history).getByText(/OPEN → IN_PROGRESS/)).toBeInTheDocument();

    const conversation = screen.getByRole("region", { name: "Conversation" });
    expect(
      within(conversation).getByText("Can you try a wired connection?"),
    ).toBeInTheDocument();

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /assign|priority|status|resolve|close|reopen|upload|delete|save/i,
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows an error state with retry when the ticket cannot be loaded", async () => {
    mocks.getTicket.mockRejectedValueOnce(new Error("Ticket unavailable"));
    renderDetail();

    expect(
      await screen.findByRole("heading", { name: "Could not load ticket" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
