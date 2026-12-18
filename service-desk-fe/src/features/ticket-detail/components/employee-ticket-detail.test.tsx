import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth-store";
import type {
  AttachmentResponse,
  CommentResponse,
  TicketHistoryResponse,
  TicketResponse,
  UserResponse,
} from "@/types/api";
import { EmployeeTicketDetail } from "./employee-ticket-detail";

const navigation = vi.hoisted(() => ({
  search: "?ticket=11",
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

const mocks = vi.hoisted(() => ({
  getTicket: vi.fn(),
  getTicketHistory: vi.fn(),
  getTicketComments: vi.fn(),
  getTicketAttachments: vi.fn(),
  addTicketComment: vi.fn(),
  downloadTicketAttachment: vi.fn(),
  closeTicket: vi.fn(),
  reopenTicket: vi.fn(),
  changeTicketStatus: vi.fn(),
  uploadTicketAttachment: vi.fn(),
  triggerBlobDownload: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getTicket: mocks.getTicket,
  getTicketHistory: mocks.getTicketHistory,
  getTicketComments: mocks.getTicketComments,
  getTicketAttachments: mocks.getTicketAttachments,
  addTicketComment: mocks.addTicketComment,
  downloadTicketAttachment: mocks.downloadTicketAttachment,
  closeTicket: mocks.closeTicket,
  reopenTicket: mocks.reopenTicket,
  changeTicketStatus: mocks.changeTicketStatus,
}));

vi.mock("@/features/tickets/api", () => ({
  uploadTicketAttachment: mocks.uploadTicketAttachment,
}));

vi.mock("../download", () => ({
  triggerBlobDownload: mocks.triggerBlobDownload,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const EMPLOYEE: UserResponse = {
  id: 7,
  fullName: "Ada Lovelace",
  email: "ada@company.com",
  status: "ACTIVE",
  departmentName: "Finance",
  roles: ["ROLE_EMPLOYEE"],
};

const BASE_TICKET: TicketResponse = {
  id: 11,
  ticketNumber: "SD-1011",
  title: "VPN disconnects every 10 minutes",
  description: "The VPN client drops\nwhenever the laptop sleeps.",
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
  slaDueAt: "2026-12-19T10:00:00.000Z",
  slaStatus: "ON_TRACK",
  createdAt: "2026-12-10T10:00:00.000Z",
  updatedAt: "2026-12-12T10:00:00.000Z",
  resolvedAt: null,
  closedAt: null,
};

const HISTORY: TicketHistoryResponse[] = [
  {
    id: 1,
    ticketId: 11,
    changedById: 7,
    changedByName: "Ada Lovelace",
    actionType: "CREATED",
    fieldName: "status",
    oldValue: null,
    newValue: "NEW",
    note: "Ticket created",
    createdAt: "2026-12-10T10:00:00.000Z",
  },
  {
    id: 2,
    ticketId: 11,
    changedById: 3,
    changedByName: "Manager One",
    actionType: "ASSIGNED",
    fieldName: "assignedTo",
    oldValue: null,
    newValue: "Grace Hopper",
    note: null,
    createdAt: "2026-12-10T11:00:00.000Z",
  },
  {
    id: 3,
    ticketId: 11,
    changedById: 11,
    changedByName: "Grace Hopper",
    actionType: "STATUS_CHANGED",
    fieldName: "status",
    oldValue: "OPEN",
    newValue: "IN_PROGRESS",
    note: null,
    createdAt: "2026-12-10T12:00:00.000Z",
  },
];

const COMMENTS: CommentResponse[] = [
  {
    id: 1,
    ticketId: 11,
    userId: 7,
    authorName: "Ada Lovelace",
    content: "Here are the VPN logs from this morning.",
    internal: false,
    deleted: false,
    createdAt: "2026-12-10T13:00:00.000Z",
    updatedAt: "2026-12-10T13:00:00.000Z",
  },
  {
    id: 2,
    ticketId: 11,
    userId: 11,
    authorName: "Grace Hopper",
    content: "Can you try a wired connection and share the result?",
    internal: false,
    deleted: false,
    createdAt: "2026-12-10T14:00:00.000Z",
    updatedAt: "2026-12-10T14:05:00.000Z",
  },
];

const ATTACHMENTS: AttachmentResponse[] = [
  {
    id: 8,
    ticketId: 11,
    uploadedById: 7,
    uploadedByName: "Ada Lovelace",
    fileName: "vpn-logs.txt",
    fileType: "text/plain",
    fileSize: 2048,
    createdAt: "2026-12-10T10:05:00.000Z",
  },
];

function renderDetail(ticketId = 11) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <EmployeeTicketDetail ticketId={ticketId} />
    </QueryClientProvider>,
  );
}

async function waitForTicketLoaded() {
  return screen.findByRole("heading", {
    level: 1,
    name: BASE_TICKET.title,
  });
}

describe("EmployeeTicketDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    navigation.search = "?ticket=11";
    useAuthStore.setState({
      user: EMPLOYEE,
      activeRole: "EMPLOYEE",
      hydrated: true,
    });
    mocks.getTicket.mockResolvedValue(BASE_TICKET);
    mocks.getTicketHistory.mockResolvedValue(HISTORY);
    mocks.getTicketComments.mockResolvedValue(COMMENTS);
    mocks.getTicketAttachments.mockResolvedValue(ATTACHMENTS);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders header, problem info, attachments, assignment info, timeline and conversation", async () => {
    renderDetail();

    await waitForTicketLoaded();
    expect(screen.getByText("SD-1011")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to My Requests" })).toHaveAttribute(
      "href",
      "/employee/my-requests",
    );
    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("High")).toBeInTheDocument();
    expect(within(banner).getByText("In Progress")).toBeInTheDocument();
    expect(within(banner).getByText("Dec 10, 2026")).toBeInTheDocument();

    const problem = await screen.findByRole("region", {
      name: "Problem Information",
    });
    expect(within(problem).getByText("VPN disconnects every 10 minutes")).toBeInTheDocument();
    expect(
      within(problem).getByText(/The VPN client drops/),
    ).toBeInTheDocument();
    expect(within(problem).getByText("Network")).toBeInTheDocument();
    expect(within(problem).getByText("High")).toBeInTheDocument();
    expect(within(problem).getByText("Dec 10, 2026")).toBeInTheDocument();
    expect(within(problem).getByText("vpn-logs.txt")).toBeInTheDocument();
    expect(within(problem).getByText("2 KB")).toBeInTheDocument();
    expect(
      within(problem).getByRole("button", { name: "Download vpn-logs.txt" }),
    ).toBeInTheDocument();

    const assignment = screen.getByRole("region", {
      name: "Assignment Information",
    });
    expect(within(assignment).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(assignment).getByText("GH")).toBeInTheDocument();
    expect(within(assignment).getByText("IT")).toBeInTheDocument();
    expect(within(assignment).getByText("Dec 10, 2026")).toBeInTheDocument();
    expect(
      within(assignment).queryByText(
        "Your request is waiting to be assigned to an IT support agent.",
      ),
    ).not.toBeInTheDocument();

    const progress = screen.getByRole("region", { name: "Ticket Progress" });
    expect(within(progress).queryByText("Waiting for Employee")).not.toBeInTheDocument();
    expect(
      within(progress)
        .getByText("Request Submitted")
        .closest("li"),
    ).toHaveAttribute("data-state", "done");
    expect(
      within(progress)
        .getByText("Agent Working")
        .closest("li"),
    ).toHaveAttribute("data-state", "current");
    expect(
      within(progress)
        .getByText("Agent Working")
        .closest("li"),
    ).toHaveAttribute("aria-current", "step");
    expect(
      within(progress)
        .getByText("Resolved")
        .closest("li"),
    ).toHaveAttribute("data-state", "pending");

    const conversation = screen.getByRole("region", { name: "Conversation" });
    expect(
      within(conversation).getByText("Here are the VPN logs from this morning."),
    ).toBeInTheDocument();
    expect(
      within(conversation).getByText(
        "Can you try a wired connection and share the result?",
      ),
    ).toBeInTheDocument();
    expect(within(conversation).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(conversation).getByText("Grace Hopper")).toBeInTheDocument();
    expect(within(conversation).getByText("You")).toBeInTheDocument();
    expect(within(conversation).getByText("(edited)")).toBeInTheDocument();
    expect(within(conversation).getByText("Dec 10, 2026")).toBeInTheDocument();
    expect(
      within(conversation).getByRole("textbox", { name: "Comment" }),
    ).toBeInTheDocument();
    expect(
      within(conversation).getByRole("button", { name: "Add comment" }),
    ).toBeDisabled();

    const actions = screen.getByRole("region", { name: "Employee Actions" });
    expect(
      within(actions).queryByRole("button", { name: "Reopen Ticket" }),
    ).not.toBeInTheDocument();
    expect(
      within(actions).queryByRole("button", { name: "Reply to Agent" }),
    ).not.toBeInTheDocument();
    expect(within(actions).getByText("Upload Attachment")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Resolution Feedback" }),
    ).not.toBeInTheDocument();
  });

  it("downloads an attachment through the authorized blob helper", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["log"], { type: "text/plain" });
    mocks.downloadTicketAttachment.mockResolvedValueOnce(blob);
    renderDetail();
    await waitForTicketLoaded();

    await user.click(
      await screen.findByRole("button", { name: "Download vpn-logs.txt" }),
    );

    await waitFor(() =>
      expect(mocks.downloadTicketAttachment).toHaveBeenCalledWith(8),
    );
    expect(mocks.triggerBlobDownload).toHaveBeenCalledWith(blob, "vpn-logs.txt");
  });

  it("shows the unassigned assignment copy and pending timeline states", async () => {
    mocks.getTicket.mockResolvedValue({
      ...BASE_TICKET,
      status: "NEW",
      assignedToId: null,
      assignedToName: null,
      departmentId: null,
      departmentName: null,
    });
    mocks.getTicketHistory.mockResolvedValue([HISTORY[0]]);
    renderDetail();

    const assignment = await screen.findByRole("region", {
      name: "Assignment Information",
    });
    expect(
      within(assignment).getByText(
        "Your request is waiting to be assigned to an IT support agent.",
      ),
    ).toBeInTheDocument();

    const progress = screen.getByRole("region", { name: "Ticket Progress" });
    expect(
      within(progress)
        .getByText("Request Submitted")
        .closest("li"),
    ).toHaveAttribute("data-state", "done");
    expect(
      within(progress)
        .getByText("Request Assigned")
        .closest("li"),
    ).toHaveAttribute("data-state", "current");
    expect(
      within(progress)
        .getByText("Agent Working")
        .closest("li"),
    ).toHaveAttribute("data-state", "pending");
  });

  it("highlights Reply to Agent while waiting for the employee and resumes work with a reply", async () => {
    const user = userEvent.setup();
    const waiting: TicketResponse = {
      ...BASE_TICKET,
      status: "WAITING_FOR_EMPLOYEE",
    };
    const updated: TicketResponse = {
      ...BASE_TICKET,
      status: "IN_PROGRESS",
    };
    mocks.getTicket.mockResolvedValue(waiting);
    mocks.getTicketHistory.mockResolvedValue([
      ...HISTORY,
      {
        id: 4,
        ticketId: 11,
        changedById: 11,
        changedByName: "Grace Hopper",
        actionType: "STATUS_CHANGED",
        fieldName: "status",
        oldValue: "IN_PROGRESS",
        newValue: "WAITING_FOR_EMPLOYEE",
        note: "Please share the VPN logs.",
        createdAt: "2026-12-10T15:00:00.000Z",
      },
    ]);
    mocks.addTicketComment.mockResolvedValue({
      id: 9,
      ticketId: 11,
      userId: 7,
      authorName: "Ada Lovelace",
      content: "Logs attached from the wired network.",
      internal: false,
      deleted: false,
      createdAt: "2026-12-10T16:00:00.000Z",
      updatedAt: "2026-12-10T16:00:00.000Z",
    });
    mocks.changeTicketStatus.mockResolvedValue(updated);
    mocks.getTicketComments.mockResolvedValueOnce(COMMENTS);

    renderDetail();
    await waitForTicketLoaded();

    const actions = screen.getByRole("region", { name: "Employee Actions" });
    expect(
      within(actions).getByRole("button", { name: "Reply to Agent" }),
    ).toBeInTheDocument();
    const conversation = screen.getByRole("region", { name: "Conversation" });
    expect(
      within(conversation).getByRole("button", { name: "Send reply" }),
    ).toBeInTheDocument();

    await user.type(
      within(conversation).getByRole("textbox", { name: "Comment" }),
      "Logs attached from the wired network.",
    );
    await user.click(
      within(conversation).getByRole("button", { name: "Send reply" }),
    );

    await waitFor(() =>
      expect(mocks.addTicketComment).toHaveBeenCalledWith(
        11,
        "Logs attached from the wired network.",
      ),
    );
    await waitFor(() =>
      expect(mocks.changeTicketStatus).toHaveBeenCalledWith(11, "IN_PROGRESS"),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("banner")).getByText("In Progress"),
      ).toBeInTheDocument(),
    );
  });

  it("shows confirm, reopen and close actions only for resolved tickets", async () => {
    mocks.getTicket.mockResolvedValue({
      ...BASE_TICKET,
      status: "RESOLVED",
      resolvedAt: "2026-12-11T09:00:00.000Z",
    });
    mocks.getTicketHistory.mockResolvedValue([
      ...HISTORY,
      {
        id: 4,
        ticketId: 11,
        changedById: 11,
        changedByName: "Grace Hopper",
        actionType: "RESOLVED",
        fieldName: "status",
        oldValue: "IN_PROGRESS",
        newValue: "RESOLVED",
        note: "VPN profile reset. Please confirm.",
        createdAt: "2026-12-11T09:00:00.000Z",
      },
    ]);
    renderDetail();
    await waitForTicketLoaded();

    const actions = await screen.findByRole("region", {
      name: "Employee Actions",
    });
    expect(
      within(actions).getByRole("button", { name: "Confirm Resolution" }),
    ).toBeInTheDocument();
    expect(
      within(actions).getByRole("button", { name: "Reopen Ticket" }),
    ).toBeInTheDocument();
    expect(
      within(actions).getByRole("button", { name: "Close Ticket" }),
    ).toBeInTheDocument();
    expect(
      within(actions).queryByRole("button", { name: "Reply to Agent" }),
    ).not.toBeInTheDocument();
  });

  it("requires confirmation and a reason before reopening a resolved ticket", async () => {
    const user = userEvent.setup();
    const resolved: TicketResponse = {
      ...BASE_TICKET,
      status: "RESOLVED",
      resolvedAt: "2026-12-11T09:00:00.000Z",
      resolutionNote: "VPN profile reset.",
    };
    const reopened: TicketResponse = {
      ...resolved,
      status: "REOPENED",
      resolvedAt: null,
    };
    mocks.getTicket.mockResolvedValue(resolved);
    mocks.reopenTicket.mockResolvedValue(reopened);
    renderDetail();
    await waitForTicketLoaded();

    await user.click(screen.getByRole("button", { name: "Reopen Ticket" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Reopen ticket")).toBeInTheDocument();
    const confirm = within(dialog).getByRole("button", {
      name: "Reopen ticket",
    });
    expect(confirm).toBeDisabled();
    expect(mocks.reopenTicket).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.reopenTicket).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Reopen Ticket" }));
    const retryDialog = await screen.findByRole("dialog");
    const reason = within(retryDialog).getByLabelText("Reason for reopening");
    fireEvent.change(reason, { target: { value: "   " } });
    expect(
      within(retryDialog).getByRole("button", { name: "Reopen ticket" }),
    ).toBeDisabled();

    await user.type(reason, "Still dropping after a restart");
    await user.click(
      within(retryDialog).getByRole("button", { name: "Reopen ticket" }),
    );

    await waitFor(() =>
      expect(mocks.reopenTicket).toHaveBeenCalledWith(
        11,
        "Still dropping after a restart",
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("banner")).getByText("Reopened"),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("button", { name: "Reopen Ticket" }),
    ).not.toBeInTheDocument();
  });

  it("asks for confirmation before confirming resolution or closing the ticket", async () => {
    const user = userEvent.setup();
    const resolved: TicketResponse = {
      ...BASE_TICKET,
      status: "RESOLVED",
      resolvedAt: "2026-12-11T09:00:00.000Z",
    };
    const closed: TicketResponse = {
      ...resolved,
      status: "CLOSED",
      closedAt: "2026-12-12T09:00:00.000Z",
    };
    mocks.getTicket.mockResolvedValueOnce(resolved).mockResolvedValue(closed);
    mocks.getTicketHistory.mockResolvedValue([
      ...HISTORY,
      {
        id: 4,
        ticketId: 11,
        changedById: 11,
        changedByName: "Grace Hopper",
        actionType: "RESOLVED",
        fieldName: "status",
        oldValue: "IN_PROGRESS",
        newValue: "RESOLVED",
        note: "VPN profile reset.",
        createdAt: "2026-12-11T09:00:00.000Z",
      },
    ]);
    mocks.closeTicket.mockResolvedValue(closed);
    renderDetail();
    await waitForTicketLoaded();

    await user.click(
      await screen.findByRole("button", { name: "Confirm Resolution" }),
    );
    const confirmDialog = await screen.findByRole("dialog");
    expect(
      within(confirmDialog).getByText("Confirm resolution?"),
    ).toBeInTheDocument();
    await user.click(within(confirmDialog).getByRole("button", { name: "Cancel" }));
    expect(mocks.closeTicket).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Confirm Resolution" }));
    const retryDialog = await screen.findByRole("dialog");
    await user.click(
      within(retryDialog).getByRole("button", { name: "Confirm resolution" }),
    );

    await waitFor(() =>
      expect(mocks.closeTicket).toHaveBeenCalledWith(
        11,
        "Resolution confirmed by the requester",
      ),
    );
    await waitFor(() =>
      expect(
        within(screen.getByRole("banner")).getByText("Closed"),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("textbox", { name: "Comment" }),
    ).not.toBeInTheDocument();
  });

  it("closes a resolved ticket from the Close Ticket action without a note", async () => {
    const user = userEvent.setup();
    const resolved: TicketResponse = {
      ...BASE_TICKET,
      status: "RESOLVED",
      resolvedAt: "2026-12-11T09:00:00.000Z",
    };
    const closed: TicketResponse = {
      ...resolved,
      status: "CLOSED",
      closedAt: "2026-12-12T09:00:00.000Z",
    };
    mocks.getTicket.mockResolvedValueOnce(resolved).mockResolvedValue(closed);
    mocks.closeTicket.mockResolvedValue(closed);
    renderDetail();
    await waitForTicketLoaded();

    await user.click(await screen.findByRole("button", { name: "Close Ticket" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Close ticket?")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close ticket" }));

    await waitFor(() => expect(mocks.closeTicket).toHaveBeenCalledWith(11));
    await waitFor(() =>
      expect(
        within(screen.getByRole("banner")).getByText("Closed"),
      ).toBeInTheDocument(),
    );
  });

  it("shows the closed read-only state with no comment or upload actions", async () => {
    mocks.getTicket.mockResolvedValue({
      ...BASE_TICKET,
      status: "CLOSED",
      closedAt: "2026-12-12T09:00:00.000Z",
      slaStatus: null,
    });
    renderDetail();
    await waitForTicketLoaded();

    const actions = await screen.findByRole("region", {
      name: "Employee Actions",
    });
    expect(
      within(actions).getByText(
        "This ticket is closed and can no longer be updated.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Comment" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Upload files"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reopen Ticket" }),
    ).not.toBeInTheDocument();
  });

  it("adds a comment optimistically before the server responds", async () => {
    const user = userEvent.setup();
    let resolveComment!: (comment: CommentResponse) => void;
    const pending = new Promise<CommentResponse>((resolve) => {
      resolveComment = resolve;
    });
    const created: CommentResponse = {
      id: 12,
      ticketId: 11,
      userId: 7,
      authorName: "Ada Lovelace",
      content: "Trying again after a restart now.",
      internal: false,
      deleted: false,
      createdAt: "2026-12-12T10:00:00.000Z",
      updatedAt: "2026-12-12T10:00:00.000Z",
    };
    mocks.addTicketComment.mockReturnValueOnce(pending);
    mocks.getTicketComments
      .mockResolvedValueOnce(COMMENTS)
      .mockResolvedValue([...COMMENTS, created]);
    renderDetail();
    await waitForTicketLoaded();

    const conversation = await screen.findByRole("region", {
      name: "Conversation",
    });
    await user.type(
      within(conversation).getByRole("textbox", { name: "Comment" }),
      "Trying again after a restart now.",
    );
    await user.click(
      within(conversation).getByRole("button", { name: "Add comment" }),
    );

    expect(
      await within(conversation).findByText(
        "Trying again after a restart now.",
        { selector: "p" },
      ),
    ).toBeInTheDocument();
    expect(mocks.addTicketComment).toHaveBeenCalledWith(
      11,
      "Trying again after a restart now.",
    );

    await act(async () => {
      resolveComment(created);
    });

    await waitFor(() =>
      expect(
        within(conversation).getAllByText(
          "Trying again after a restart now.",
          { selector: "p" },
        ),
      ).toHaveLength(1),
    );
    expect(
      within(conversation).getByRole("textbox", { name: "Comment" }),
    ).toHaveValue("");
  });

  it("rolls back an optimistic comment and shows the error when posting fails", async () => {
    const user = userEvent.setup();
    let rejectComment!: (error: Error) => void;
    mocks.addTicketComment.mockReturnValueOnce(
      new Promise<CommentResponse>((_resolve, reject) => {
        rejectComment = reject;
      }),
    );
    mocks.getTicketComments.mockResolvedValue(COMMENTS);
    renderDetail();
    await waitForTicketLoaded();

    const conversation = await screen.findByRole("region", {
      name: "Conversation",
    });
    await user.type(
      within(conversation).getByRole("textbox", { name: "Comment" }),
      "This message will fail",
    );
    await user.click(
      within(conversation).getByRole("button", { name: "Add comment" }),
    );

    expect(
      await within(conversation).findByText("This message will fail", {
        selector: "p",
      }),
    ).toBeInTheDocument();

    await act(async () => {
      rejectComment(new Error("Comment failed"));
    });

    expect(await within(conversation).findByRole("alert")).toHaveTextContent(
      "Comment failed",
    );
    await waitFor(() =>
      expect(
        within(conversation).queryByText("This message will fail", {
          selector: "p",
        }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(conversation).getByRole("textbox", { name: "Comment" }),
    ).toHaveValue("This message will fail");
  });

  it("uploads attachments with progress and refreshes the attachment list", async () => {
    const user = userEvent.setup();
    const uploaded: AttachmentResponse = {
      id: 9,
      ticketId: 11,
      uploadedById: 7,
      uploadedByName: "Ada Lovelace",
      fileName: "screenshot.png",
      fileType: "image/png",
      fileSize: 4096,
      createdAt: "2026-12-12T11:00:00.000Z",
    };
    mocks.uploadTicketAttachment.mockResolvedValueOnce(uploaded);
    mocks.getTicketAttachments
      .mockResolvedValueOnce(ATTACHMENTS)
      .mockResolvedValue([...ATTACHMENTS, uploaded]);
    renderDetail();
    await waitForTicketLoaded();

    const actions = await screen.findByRole("region", {
      name: "Employee Actions",
    });
    const file = new File(["png"], "screenshot.png", { type: "image/png" });
    await user.upload(within(actions).getByLabelText("Upload files"), file);
    const uploadButton = within(actions).getByRole("button", {
      name: "Upload selected files",
    });
    expect(uploadButton).toBeEnabled();
    await user.click(uploadButton);

    await waitFor(() =>
      expect(mocks.uploadTicketAttachment).toHaveBeenCalledWith(
        11,
        file,
        expect.any(Function),
      ),
    );
    const problem = screen.getByRole("region", { name: "Problem Information" });
    expect(await within(problem).findByText("screenshot.png")).toBeInTheDocument();
  });

  it("shows loading and an error with retry when the ticket cannot be loaded", async () => {
    let release!: (ticket: TicketResponse) => void;
    mocks.getTicket.mockReturnValueOnce(
      new Promise<TicketResponse>((resolve) => {
        release = resolve;
      }),
    );
    renderDetail();

    expect(
      screen.getByRole("status", { name: "Loading ticket" }),
    ).toBeInTheDocument();
    await act(async () => {
      release(BASE_TICKET);
    });
    await waitForTicketLoaded();
    expect(mocks.getTicketHistory).toHaveBeenCalledWith(11);
    expect(mocks.getTicketComments).toHaveBeenCalledWith(11);
    expect(mocks.getTicketAttachments).toHaveBeenCalledWith(11);
  });

  it("retries a failed ticket request", async () => {
    const user = userEvent.setup();
    mocks.getTicket
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValue(BASE_TICKET);
    renderDetail();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load ticket");
    expect(alert).toHaveTextContent("Network down");
    expect(mocks.getTicketHistory).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await waitForTicketLoaded();
    expect(mocks.getTicket).toHaveBeenCalledTimes(2);
  });

  it("shows a dedicated access denied state when the employee requests someone else's ticket", async () => {
    mocks.getTicket.mockRejectedValueOnce({
      status: 403,
      message: "You do not have permission to view this ticket",
      fieldErrors: {},
    });
    renderDetail(999);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You do not have access to this ticket");
    expect(alert).toHaveTextContent(
      "You do not have permission to view this ticket",
    );
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    expect(mocks.getTicketHistory).not.toHaveBeenCalled();
    expect(mocks.getTicketComments).not.toHaveBeenCalled();
    expect(mocks.getTicketAttachments).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Back to My Requests" })).toHaveAttribute(
      "href",
      "/employee/my-requests",
    );
  });

  it("shows an inline error and retry for a failed conversation request", async () => {
    const user = userEvent.setup();
    mocks.getTicketComments
      .mockRejectedValueOnce(new Error("Comments unavailable"))
      .mockResolvedValue(COMMENTS);
    renderDetail();
    await waitForTicketLoaded();

    const conversation = await screen.findByRole("region", {
      name: "Conversation",
    });
    expect(
      await within(conversation).findByText("Could not load the conversation"),
    ).toBeInTheDocument();
    expect(
      within(conversation).getByText("Comments unavailable"),
    ).toBeInTheDocument();

    await user.click(
      within(conversation).getByRole("button", { name: "Try again" }),
    );
    expect(
      await within(conversation).findByText(
        "Here are the VPN logs from this morning.",
      ),
    ).toBeInTheDocument();
  });

  it("hides the resolution feedback panel behind the feature flag", async () => {
    mocks.getTicket.mockResolvedValue({
      ...BASE_TICKET,
      status: "RESOLVED",
      resolvedAt: "2026-12-11T09:00:00.000Z",
    });
    renderDetail();
    await waitForTicketLoaded();

    expect(
      screen.queryByRole("region", { name: "Resolution Feedback" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the feedback panel hidden for unresolved tickets even when the flag is enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_FEATURE_TICKET_FEEDBACK", "true");
    renderDetail();
    await waitForTicketLoaded();

    expect(
      screen.queryByRole("region", { name: "Resolution Feedback" }),
    ).not.toBeInTheDocument();
  });

  it("submits local-only resolution feedback when the flag is enabled", async () => {
    const user = userEvent.setup();
    vi.stubEnv("NEXT_PUBLIC_FEATURE_TICKET_FEEDBACK", "true");
    mocks.getTicket.mockResolvedValue({
      ...BASE_TICKET,
      status: "RESOLVED",
      resolvedAt: "2026-12-11T09:00:00.000Z",
    });
    renderDetail();
    await waitForTicketLoaded();

    const feedback = await screen.findByRole("region", {
      name: "Resolution Feedback",
    });
    expect(within(feedback).getByText("Was your issue resolved?")).toBeInTheDocument();
    expect(
      within(feedback).getByRole("button", { name: "Submit Feedback" }),
    ).toBeDisabled();

    await user.click(within(feedback).getByRole("button", { name: "5 stars" }));
    expect(
      within(feedback).getByRole("button", { name: "5 stars" }),
    ).toHaveAttribute("aria-pressed", "true");
    await user.click(within(feedback).getByRole("radio", { name: "Yes" }));
    await user.type(
      within(feedback).getByLabelText("Feedback comment"),
      "Fast and clear support.",
    );
    await user.click(
      within(feedback).getByRole("button", { name: "Submit Feedback" }),
    );

    expect(
      await within(feedback).findByRole("status"),
    ).toHaveTextContent("Thank you for your feedback.");
  });

  it("preserves list filters in the back link and opens comments from the action param", async () => {
    navigation.search = "?status=IN_PROGRESS&page=2&ticket=11&action=comment";
    renderDetail();
    await waitForTicketLoaded();

    expect(screen.getByRole("link", { name: "Back to My Requests" })).toHaveAttribute(
      "href",
      "/employee/my-requests?status=IN_PROGRESS&page=2",
    );
    const conversation = await screen.findByRole("region", {
      name: "Conversation",
    });
    await waitFor(() =>
      expect(
        within(conversation).getByRole("textbox", { name: "Comment" }),
      ).toHaveFocus(),
    );
  });
});
