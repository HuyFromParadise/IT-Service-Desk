import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketHistoryResponse,
  TicketResponse,
  UserResponse,
} from "@/types/api";
import { AgentTicketDetail } from "./agent-ticket-detail";

const nav = vi.hoisted(() => {
  const state = { search: "?status=OPEN&ticket=12" };
  return { state };
});

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.state.search),
}));

const mocks = vi.hoisted(() => ({
  getTicket: vi.fn(),
  getTicketHistory: vi.fn(),
  getTicketComments: vi.fn(),
  addTicketComment: vi.fn(),
  changeTicketStatus: vi.fn(),
  getTicketAttachments: vi.fn(),
  downloadTicketAttachment: vi.fn(),
  deleteTicketAttachment: vi.fn(),
  uploadTicketAttachment: vi.fn(),
  triggerBlobDownload: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/features/ticket-detail/api", () => ({
  getTicket: mocks.getTicket,
  getTicketHistory: mocks.getTicketHistory,
  getTicketComments: mocks.getTicketComments,
  addTicketComment: mocks.addTicketComment,
  changeTicketStatus: mocks.changeTicketStatus,
  getTicketAttachments: mocks.getTicketAttachments,
  downloadTicketAttachment: mocks.downloadTicketAttachment,
  deleteTicketAttachment: mocks.deleteTicketAttachment,
}));

vi.mock("@/features/tickets/api", () => ({
  uploadTicketAttachment: mocks.uploadTicketAttachment,
}));

vi.mock("@/features/ticket-detail/download", () => ({
  triggerBlobDownload: mocks.triggerBlobDownload,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const AGENT: UserResponse = {
  id: 11,
  fullName: "Grace Hopper",
  email: "grace@company.com",
  status: "ACTIVE",
  departmentName: "IT",
  roles: ["ROLE_AGENT"],
};

function ticket(
  overrides: Partial<TicketResponse> = {},
): TicketResponse {
  return {
    id: 12,
    ticketNumber: "SD-1012",
    title: "VPN disconnects after sleep",
    description: "Line one\nLine two with a very long unbroken token ".repeat(
      3,
    ),
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "IN_PROGRESS",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 1,
    departmentName: "IT",
    resolutionNote: null,
    // 65.5 minutes past the deadline (30s buffer absorbs render drift).
    slaDueAt: new Date(Date.now() - 65.5 * 60 * 1000).toISOString(),
    slaStatus: "BREACHED",
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-18T09:00:00.000Z",
    resolvedAt: null,
    closedAt: null,
    ...overrides,
  };
}

const HISTORY: TicketHistoryResponse[] = [
  {
    id: 1,
    ticketId: 12,
    changedById: 7,
    changedByName: "Ada Lovelace",
    actionType: "CREATED",
    fieldName: "status",
    oldValue: null,
    newValue: "NEW",
    note: null,
    createdAt: "2026-12-17T10:00:00.000Z",
  },
  {
    id: 2,
    ticketId: 12,
    changedById: 3,
    changedByName: "Manager One",
    actionType: "ASSIGNED",
    fieldName: "assignedTo",
    oldValue: null,
    newValue: "Grace Hopper",
    note: "Network specialist",
    createdAt: "2026-12-17T11:00:00.000Z",
  },
];

const ATTACHMENTS: AttachmentResponse[] = [
  {
    id: 8,
    ticketId: 12,
    uploadedById: 11,
    uploadedByName: "Grace Hopper",
    fileName: "vpn-logs.txt",
    fileType: "text/plain",
    fileSize: 2048,
    createdAt: "2026-12-17T12:00:00.000Z",
  },
  {
    id: 9,
    ticketId: 12,
    uploadedById: 7,
    uploadedByName: "Ada Lovelace",
    fileName: "employee-screenshot.png",
    fileType: "image/png",
    fileSize: 40960,
    createdAt: "2026-12-17T12:30:00.000Z",
  },
];

const COMMENTS: CommentResponse[] = [
  {
    id: 21,
    ticketId: 12,
    userId: 7,
    authorName: "Ada Lovelace",
    content: "The VPN still drops after sleep.",
    internal: false,
    deleted: false,
    createdAt: "2026-12-17T12:45:00.000Z",
    updatedAt: "2026-12-17T12:45:00.000Z",
  },
  {
    id: 22,
    ticketId: 12,
    userId: 11,
    authorName: "Grace Hopper",
    content: "Please try the steps in the attached guide.",
    internal: false,
    deleted: false,
    createdAt: "2026-12-17T13:00:00.000Z",
    updatedAt: "2026-12-17T13:20:00.000Z",
  },
];

function renderDetail() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AgentTicketDetail ticketId={12} />
    </QueryClientProvider>,
  );
}

describe("AgentTicketDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    nav.state.search = "?status=OPEN&ticket=12";
    useAuthStore.setState({
      user: AGENT,
      activeRole: "AGENT",
      hydrated: true,
    });
    mocks.getTicket.mockResolvedValue(ticket());
    mocks.getTicketHistory.mockResolvedValue(HISTORY);
    mocks.getTicketComments.mockResolvedValue(COMMENTS);
    mocks.getTicketAttachments.mockResolvedValue(ATTACHMENTS);
    mocks.changeTicketStatus.mockImplementation(
      async (_ticketId: number, status: TicketResponse["status"], note?: string) =>
        ticket({
          status,
          resolutionNote: status === "RESOLVED" ? (note ?? null) : null,
          resolvedAt:
            status === "RESOLVED" ? "2026-12-18T12:30:00.000Z" : null,
        }),
    );
  });

  it("shows a loading state", () => {
    mocks.getTicket.mockReturnValue(new Promise(() => {}));
    renderDetail();

    expect(
      screen.getByRole("status", { name: "Loading ticket" }),
    ).toBeInTheDocument();
  });

  it("renders the header badges and ticket information", async () => {
    renderDetail();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "VPN disconnects after sleep",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("SD-1012")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.getAllByText("Breached").length).toBeGreaterThan(0);

    const info = screen.getByRole("region", { name: "Ticket Information" });
    expect(within(info).getByText("Network")).toBeInTheDocument();
    expect(within(info).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(info).getByText("IT")).toBeInTheDocument();
    expect(within(info).getByText("Dec 17, 2026")).toBeInTheDocument();
    expect(
      within(info).getByText(/Line one\s*Line two/),
    ).toBeInTheDocument();
  });

  it("links back to the list preserving filter state", async () => {
    renderDetail();
    await screen.findByRole("heading", { level: 1 });

    expect(
      screen.getByRole("link", { name: "Back to My Tickets" }),
    ).toHaveAttribute("href", "/agent/my-tickets?status=OPEN");
  });

  it("derives assignment information from history", async () => {
    renderDetail();
    const assignment = await screen.findByRole("region", {
      name: "Assignment Information",
    });

    expect(within(assignment).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(assignment).getByText("Manager One")).toBeInTheDocument();
    expect(within(assignment).getByText("Dec 17, 2026")).toBeInTheDocument();
    expect(within(assignment).getByText("Network specialist")).toBeInTheDocument();
  });

  it("shows the unassigned copy when history has no assignment", async () => {
    mocks.getTicketHistory.mockResolvedValue([HISTORY[0]]);
    renderDetail();

    const assignment = await screen.findByRole("region", {
      name: "Assignment Information",
    });
    expect(
      within(assignment).getByText("No agent is assigned to this ticket."),
    ).toBeInTheDocument();
  });

  it("renders breach copy and an overdue label without negative timers", async () => {
    const due = new Date(Date.now() - 65.5 * 60 * 1000);
    mocks.getTicket.mockResolvedValue(
      ticket({ slaDueAt: due.toISOString(), slaStatus: "BREACHED" }),
    );
    renderDetail();
    const sla = await screen.findByRole("region", { name: "SLA Information" });

    expect(
      within(sla).getByText(
        "This ticket has exceeded its resolution deadline.",
      ),
    ).toBeInTheDocument();
    const remaining = within(sla).getByText(/Overdue by/);
    expect(remaining.textContent).not.toMatch(/-\d/);
    expect(
      within(sla).getByText(
        new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }).format(due),
      ),
    ).toBeInTheDocument();
  });

  it("shows remaining time and no breach copy for healthy SLAs", async () => {
    mocks.getTicket.mockResolvedValue(
      ticket({
        slaDueAt: new Date(Date.now() + 90.5 * 60 * 1000).toISOString(),
        slaStatus: "ON_TRACK",
      }),
    );
    renderDetail();

    const sla = await screen.findByRole("region", { name: "SLA Information" });
    expect(within(sla).getByText("1h 30m left")).toBeInTheDocument();
    expect(
      within(sla).queryByText(
        "This ticket has exceeded its resolution deadline.",
      ),
    ).toBeNull();
  });

  it("lists attachments with authorized download and own-upload delete", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["log"], { type: "text/plain" });
    mocks.downloadTicketAttachment.mockResolvedValueOnce(blob);
    renderDetail();

    const attachments = await screen.findByRole("region", {
      name: "Attachments",
    });
    expect(within(attachments).getByText("vpn-logs.txt")).toBeInTheDocument();
    expect(within(attachments).getByText(/2 KB/)).toBeInTheDocument();
    expect(within(attachments).getByText(/40 KB/)).toBeInTheDocument();
    expect(
      within(attachments).getByRole("button", {
        name: "Download vpn-logs.txt",
      }),
    ).toBeInTheDocument();

    // Only the agent's own upload can be deleted.
    expect(
      within(attachments).getByRole("button", {
        name: "Delete vpn-logs.txt",
      }),
    ).toBeInTheDocument();
    expect(
      within(attachments).queryByRole("button", {
        name: "Delete employee-screenshot.png",
      }),
    ).toBeNull();

    await user.click(
      within(attachments).getByRole("button", {
        name: "Download vpn-logs.txt",
      }),
    );
    await waitFor(() =>
      expect(mocks.downloadTicketAttachment).toHaveBeenCalledWith(8),
    );
    expect(mocks.triggerBlobDownload).toHaveBeenCalledWith(
      blob,
      "vpn-logs.txt",
    );
  });

  it("deletes an own attachment after confirmation", async () => {
    const user = userEvent.setup();
    mocks.deleteTicketAttachment.mockResolvedValue(undefined);
    mocks.getTicketAttachments
      .mockResolvedValueOnce(ATTACHMENTS)
      .mockResolvedValue([ATTACHMENTS[1]]);
    renderDetail();

    const attachments = await screen.findByRole("region", {
      name: "Attachments",
    });
    await user.click(
      within(attachments).getByRole("button", {
        name: "Delete vpn-logs.txt",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delete attachment?")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/vpn-logs\.txt/),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", {
        name: "Delete attachment",
      }),
    );

    await waitFor(() =>
      expect(mocks.deleteTicketAttachment).toHaveBeenCalledWith(8),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("region", { name: "Attachments" })).queryByText(
          "vpn-logs.txt",
        ),
      ).toBeNull(),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Attachment deleted",
    );
  });

  it("hides delete on terminal tickets", async () => {
    mocks.getTicket.mockResolvedValue(
      ticket({ status: "CLOSED", closedAt: "2026-12-18T10:00:00.000Z" }),
    );
    renderDetail();

    const attachments = await screen.findByRole("region", {
      name: "Attachments",
    });
    expect(
      within(attachments).queryByRole("button", {
        name: "Delete vpn-logs.txt",
      }),
    ).toBeNull();
    expect(
      within(attachments).queryByRole("button", {
        name: "Upload Attachment",
      }),
    ).toBeNull();
  });

  it("uploads attachments with progress", async () => {
    const user = userEvent.setup();
    const uploaded: AttachmentResponse = {
      id: 10,
      ticketId: 12,
      uploadedById: 11,
      uploadedByName: "Grace Hopper",
      fileName: "capture.png",
      fileType: "image/png",
      fileSize: 1024,
      createdAt: "2026-12-18T10:00:00.000Z",
    };
    mocks.uploadTicketAttachment.mockResolvedValueOnce(uploaded);
    mocks.getTicketAttachments
      .mockResolvedValueOnce(ATTACHMENTS)
      .mockResolvedValue([...ATTACHMENTS, uploaded]);
    renderDetail();

    const attachments = await screen.findByRole("region", {
      name: "Attachments",
    });
    const file = new File(["png"], "capture.png", { type: "image/png" });
    await user.upload(
      within(attachments).getByLabelText("Upload files"),
      file,
    );
    await user.click(
      within(attachments).getByRole("button", {
        name: "Upload Attachment",
      }),
    );

    await waitFor(() =>
      expect(mocks.uploadTicketAttachment).toHaveBeenCalledWith(
        12,
        file,
        expect.any(Function),
      ),
    );
    expect(
      await within(
        screen.getByRole("region", { name: "Attachments" }),
      ).findByText("capture.png"),
    ).toBeInTheDocument();
  });

  it("shows a dedicated access denied state", async () => {
    mocks.getTicket.mockRejectedValueOnce({
      status: 403,
      message: "You do not have permission to view this ticket",
      fieldErrors: {},
    });
    renderDetail();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You do not have access to this ticket");
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });

  it("shows an error state with retry for other failures", async () => {
    const user = userEvent.setup();
    mocks.getTicket
      .mockRejectedValueOnce(new Error("Ticket unavailable"))
      .mockResolvedValue(ticket());
    renderDetail();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load ticket");
    expect(alert).toHaveTextContent("Ticket unavailable");

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { level: 1 });
    expect(mocks.getTicket).toHaveBeenCalledTimes(2);
  });

  it.each([
    {
      status: "NEW",
      actions: [],
      menu: [],
      copy: "A manager must open this ticket before work can start.",
    },
    {
      status: "OPEN",
      actions: ["Start Working"],
      menu: ["In Progress"],
      copy: null,
    },
    {
      status: "IN_PROGRESS",
      actions: ["Request More Information", "Resolve Ticket"],
      menu: ["Waiting for Employee", "Resolved"],
      copy: null,
    },
    {
      status: "WAITING_FOR_EMPLOYEE",
      actions: ["Continue Working"],
      menu: ["In Progress"],
      copy: null,
    },
    {
      status: "RESOLVED",
      actions: [],
      menu: [],
      copy: "No agent status changes are available for this ticket.",
    },
    {
      status: "REOPENED",
      actions: ["Continue Working"],
      menu: ["In Progress"],
      copy: null,
    },
    {
      status: "CLOSED",
      actions: [],
      menu: [],
      copy: "This ticket is closed and can no longer be updated.",
    },
    {
      status: "CANCELLED",
      actions: [],
      menu: [],
      copy: "This ticket is cancelled and can no longer be updated.",
    },
  ] as const)(
    "mirrors the agent transition matrix for $status",
    async ({ status, actions, menu, copy }) => {
      const user = userEvent.setup();
      mocks.getTicket.mockResolvedValue(ticket({ status }));
      renderDetail();

      const region = await screen.findByRole("region", {
        name: "Agent Actions",
      });

      for (const label of actions) {
        expect(
          within(region).getByRole("button", { name: label }),
        ).toBeInTheDocument();
      }
      for (const label of [
        "Start Working",
        "Continue Working",
        "Request More Information",
        "Resolve Ticket",
      ]) {
        if (!(actions as readonly string[]).includes(label)) {
          expect(
            within(region).queryByRole("button", { name: label }),
          ).toBeNull();
        }
      }

      if (menu.length > 0) {
        await user.click(
          within(region).getByRole("button", { name: "Change Status" }),
        );
        for (const label of menu) {
          expect(
            await screen.findByRole("menuitem", { name: label }),
          ).toBeInTheDocument();
        }
        for (const label of ["Waiting for Employee", "Resolved"]) {
          if (!(menu as readonly string[]).includes(label)) {
            expect(
              screen.queryByRole("menuitem", { name: label }),
            ).toBeNull();
          }
        }
      } else {
        expect(
          within(region).queryByRole("button", { name: "Change Status" }),
        ).toBeNull();
        expect(within(region).getByText(copy!)).toBeInTheDocument();
      }

      if (status === "CLOSED" || status === "CANCELLED") {
        expect(screen.queryByLabelText("Comment")).toBeNull();
        expect(screen.queryByLabelText("Upload files")).toBeNull();
      }
    },
  );

  it("starts work on an OPEN ticket and refreshes the detail", async () => {
    const user = userEvent.setup();
    mocks.getTicket.mockResolvedValue(ticket({ status: "OPEN" }));
    renderDetail();

    const region = await screen.findByRole("region", {
      name: "Agent Actions",
    });
    await user.click(
      within(region).getByRole("button", { name: "Start Working" }),
    );

    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
        12,
        "IN_PROGRESS",
      ),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Ticket moved to In Progress",
    );
    expect(
      await within(region).findByRole("button", {
        name: "Request More Information",
      }),
    ).toBeInTheDocument();
  });

  it("disables workflow actions while a status change is pending", async () => {
    const user = userEvent.setup();
    mocks.getTicket.mockResolvedValue(ticket({ status: "OPEN" }));
    mocks.changeTicketStatus.mockReturnValue(new Promise(() => {}));
    renderDetail();

    const region = await screen.findByRole("region", {
      name: "Agent Actions",
    });
    await user.click(
      within(region).getByRole("button", { name: "Start Working" }),
    );

    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledTimes(1),
    );
    expect(
      within(region).getByRole("button", { name: "Start Working" }),
    ).toBeDisabled();
    expect(
      within(region).getByRole("button", { name: "Change Status" }),
    ).toBeDisabled();
  });

  it("resumes a WAITING_FOR_EMPLOYEE ticket from the status menu", async () => {
    const user = userEvent.setup();
    mocks.getTicket.mockResolvedValue(
      ticket({ status: "WAITING_FOR_EMPLOYEE" }),
    );
    renderDetail();

    const region = await screen.findByRole("region", {
      name: "Agent Actions",
    });
    await user.click(
      within(region).getByRole("button", { name: "Change Status" }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: "In Progress" }),
    );

    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
        12,
        "IN_PROGRESS",
      ),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Ticket moved to In Progress",
    );
  });

  it("requests more information with a required note", async () => {
    const user = userEvent.setup();
    renderDetail();

    const region = await screen.findByRole("region", {
      name: "Agent Actions",
    });
    await user.click(
      within(region).getByRole("button", {
        name: "Request More Information",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Send Request" }),
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Please describe the information needed.",
    );
    expect(mocks.changeTicketStatus).not.toHaveBeenCalled();

    await user.type(
      within(dialog).getByLabelText("Information needed"),
      "Please send the VPN logs from the affected laptop.",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Send Request" }),
    );

    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
        12,
        "WAITING_FOR_EMPLOYEE",
        "Please send the VPN logs from the affected laptop.",
      ),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Information requested");
    expect(
      await within(region).findByRole("button", { name: "Continue Working" }),
    ).toBeInTheDocument();
  });

  it("resolves a ticket with a composed note and attachments", async () => {
    const user = userEvent.setup();
    mocks.uploadTicketAttachment.mockResolvedValue({
      id: 10,
      ticketId: 12,
      uploadedById: 11,
      uploadedByName: "Grace Hopper",
      fileName: "vpn-fix.png",
      fileType: "image/png",
      fileSize: 1024,
      createdAt: "2026-12-18T12:25:00.000Z",
    });
    renderDetail();

    const region = await screen.findByRole("region", {
      name: "Agent Actions",
    });
    await user.click(
      within(region).getByRole("button", { name: "Resolve Ticket" }),
    );

    const dialog = await screen.findByRole("dialog");
    await user.type(
      within(dialog).getByLabelText(/Resolution Summary/),
      "Reconnected VPN client",
    );
    await user.type(
      within(dialog).getByLabelText(/Resolution Details/),
      "Reset the adapter and reissued the profile.",
    );
    await user.type(
      within(dialog).getByLabelText(/Root Cause/),
      "Stale network profile",
    );
    const file = new File(["png"], "vpn-fix.png", { type: "image/png" });
    await user.upload(within(dialog).getByLabelText("Upload files"), file);
    await user.click(
      within(dialog).getByRole("button", { name: "Confirm Resolution" }),
    );

    await waitFor(() =>
      expect(mocks.uploadTicketAttachment).toHaveBeenCalledWith(12, file),
    );
    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
        12,
        "RESOLVED",
        "Resolution Summary: Reconnected VPN client\n\nResolution Details: Reset the adapter and reissued the profile.\n\nRoot Cause: Stale network profile",
      ),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Ticket resolved");
    expect(
      await within(region).findByText(
        "No agent status changes are available for this ticket.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the conversation with authors, edited markers and your reply", async () => {
    renderDetail();

    const comm = await screen.findByRole("region", { name: "Communication" });
    expect(within(comm).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(comm).getByText("Grace Hopper")).toBeInTheDocument();
    expect(
      within(comm).getByText("The VPN still drops after sleep."),
    ).toBeInTheDocument();
    expect(within(comm).getByText("(edited)")).toBeInTheDocument();
    expect(within(comm).getByText("You")).toBeInTheDocument();
  });

  it("replies to the employee and resumes a WAITING_FOR_EMPLOYEE ticket", async () => {
    const user = userEvent.setup();
    mocks.getTicket.mockResolvedValue(
      ticket({ status: "WAITING_FOR_EMPLOYEE" }),
    );
    const created: CommentResponse = {
      id: 23,
      ticketId: 12,
      userId: 11,
      authorName: "Grace Hopper",
      content: "Here are the steps to reconnect.",
      internal: false,
      deleted: false,
      createdAt: "2026-12-18T12:40:00.000Z",
      updatedAt: "2026-12-18T12:40:00.000Z",
    };
    mocks.addTicketComment.mockResolvedValue(created);
    mocks.getTicketComments
      .mockResolvedValueOnce(COMMENTS)
      .mockResolvedValueOnce([...COMMENTS, created]);

    renderDetail();
    await screen.findByRole("region", { name: "Communication" });
    await user.type(
      screen.getByLabelText("Comment"),
      "Here are the steps to reconnect.",
    );
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    await waitFor(() =>
      expect(mocks.addTicketComment).toHaveBeenCalledWith(
        12,
        "Here are the steps to reconnect.",
      ),
    );
    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(
        12,
        "IN_PROGRESS",
      ),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Reply sent");
    expect(
      await screen.findByText("Here are the steps to reconnect."),
    ).toBeInTheDocument();
  });

  it("focuses the composer from Reply to Employee", async () => {
    const user = userEvent.setup();
    renderDetail();

    const region = await screen.findByRole("region", {
      name: "Agent Actions",
    });
    await user.click(
      within(region).getByRole("button", { name: "Reply to Employee" }),
    );

    expect(screen.getByLabelText("Comment")).toHaveFocus();
  });

  it("renders the history timeline with action icons and actors", async () => {
    mocks.getTicketHistory.mockResolvedValue([
      ...HISTORY,
      {
        id: 3,
        ticketId: 12,
        changedById: 3,
        changedByName: "Manager One",
        actionType: "PRIORITY_CHANGED",
        fieldName: "priority",
        oldValue: "HIGH",
        newValue: "CRITICAL",
        note: "Customer impact widened",
        createdAt: "2026-12-17T13:30:00.000Z",
      },
      {
        id: 4,
        ticketId: 12,
        changedById: 11,
        changedByName: "Grace Hopper",
        actionType: "RESOLVED",
        fieldName: "status",
        oldValue: "IN_PROGRESS",
        newValue: "RESOLVED",
        note: "Resolution Summary: Reconnected VPN",
        createdAt: "2026-12-18T09:30:00.000Z",
      },
      {
        id: 5,
        ticketId: 12,
        changedById: 7,
        changedByName: "Ada Lovelace",
        actionType: "REOPENED",
        fieldName: "status",
        oldValue: "RESOLVED",
        newValue: "REOPENED",
        note: "Still dropping",
        createdAt: "2026-12-18T10:00:00.000Z",
      },
    ] satisfies TicketHistoryResponse[]);
    renderDetail();

    const timeline = await screen.findByRole("region", {
      name: "Ticket History",
    });
    expect(within(timeline).getByText("Ticket created")).toBeInTheDocument();
    expect(within(timeline).getByText("Agent assigned")).toBeInTheDocument();
    expect(
      within(timeline).getAllByText(/Manager One/).length,
    ).toBeGreaterThan(0);
    expect(within(timeline).getByText("Priority changed")).toBeInTheDocument();
    expect(within(timeline).getByText("High to Critical")).toBeInTheDocument();
    expect(within(timeline).getByText("Ticket resolved")).toBeInTheDocument();
    expect(within(timeline).getByText("Ticket reopened")).toBeInTheDocument();
    expect(
      within(timeline).getByText("Resolution Summary: Reconnected VPN"),
    ).toBeInTheDocument();
    expect(
      within(timeline).getAllByText(/Ada Lovelace/).length,
    ).toBeGreaterThan(0);
    expect(
      within(timeline).getAllByText(/Grace Hopper/).length,
    ).toBeGreaterThan(0);
  });

  it("shows a conversation error without hiding the rest of the ticket", async () => {
    mocks.getTicketComments.mockRejectedValueOnce(
      new Error("Comments unavailable"),
    );
    renderDetail();

    expect(
      await screen.findByRole("heading", { level: 1 }),
    ).toBeInTheDocument();
    const comm = await screen.findByRole("region", { name: "Communication" });
    expect(within(comm).getByRole("alert")).toHaveTextContent(
      "Could not load the conversation",
    );
    expect(within(comm).getByRole("alert")).toHaveTextContent(
      "Comments unavailable",
    );
  });
});
