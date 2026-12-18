import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate } from "@/lib/format";
import type {
  AttachmentResponse,
  CategoryResponse,
  TicketResponse,
} from "@/types/api";
import { TICKET_DRAFT_KEY } from "../draft";
import { CreateTicketFlow } from "./create-ticket-flow";

const mocks = vi.hoisted(() => ({
  getCategories: vi.fn(),
  createTicket: vi.fn(),
  uploadTicketAttachment: vi.fn(),
}));

vi.mock("../api", () => ({
  getCategories: mocks.getCategories,
  createTicket: mocks.createTicket,
  uploadTicketAttachment: mocks.uploadTicketAttachment,
}));

const CATEGORIES: CategoryResponse[] = [
  {
    id: 3,
    name: "Network",
    description: "Connectivity issues",
    defaultDepartmentId: 1,
    defaultDepartmentName: "IT",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 4,
    name: "Hardware",
    description: "Laptop and printer issues",
    defaultDepartmentId: 1,
    defaultDepartmentName: "IT",
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 5,
    name: "Retired category",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: false,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
];

const CREATED_TICKET: TicketResponse = {
  id: 42,
  ticketNumber: "SD-1042",
  title: "VPN disconnects every 10 minutes",
  description: "Details",
  categoryId: 3,
  categoryName: "Network",
  priority: "MEDIUM",
  status: "NEW",
  createdById: 7,
  createdByName: "Ada Lovelace",
  assignedToId: null,
  assignedToName: null,
  departmentId: 1,
  departmentName: "IT",
  resolutionNote: null,
  slaDueAt: null,
  slaStatus: null,
  createdAt: "2026-12-18T10:00:00.000Z",
  updatedAt: "2026-12-18T10:00:00.000Z",
  resolvedAt: null,
  closedAt: null,
};

const UPLOADED_ATTACHMENT: AttachmentResponse = {
  id: 9,
  ticketId: 42,
  uploadedById: 7,
  uploadedByName: "Ada Lovelace",
  fileName: "error.png",
  fileType: "image/png",
  fileSize: 10,
  createdAt: "2026-12-18T10:01:00.000Z",
};

const SUBJECT = "VPN disconnects every 10 minutes";
const DESCRIPTION = "VPN disconnects every 10 minutes on Windows 11.";
const STARTED_AT = "2026-12-18T09:00";

function renderFlow() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <CreateTicketFlow />
    </QueryClientProvider>,
  );
}

async function visibleStepSection(): Promise<HTMLElement> {
  const heading = await screen.findByRole("heading", { level: 2 });
  return heading.closest("section") as HTMLElement;
}

async function fillBasicAndContinue(
  user: ReturnType<typeof userEvent.setup>,
  options: {
    priority?: "Low" | "Medium" | "High" | "Critical";
    subject?: string;
    description?: string;
  } = {},
) {
  await screen.findByRole("option", { name: "Network" });
  fireEvent.change(screen.getByLabelText("Subject"), {
    target: { value: options.subject ?? SUBJECT },
  });
  await user.selectOptions(screen.getByLabelText("Category"), "3");
  if (options.priority && options.priority !== "Medium") {
    await user.click(screen.getByRole("radio", { name: options.priority }));
  }
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: options.description ?? DESCRIPTION },
  });
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { level: 2, name: "Problem Details" });
}

async function fillDetailsAndContinue(
  user: ReturnType<typeof userEvent.setup>,
  options: {
    startedAt?: string;
    includeOptional?: boolean;
  } = {},
) {
  fireEvent.change(screen.getByLabelText("When did the problem start?"), {
    target: { value: options.startedAt ?? STARTED_AT },
  });
  if (options.includeOptional ?? true) {
    fireEvent.change(
      screen.getByLabelText("Affected device or asset (optional)"),
      { target: { value: "Dell Latitude 7440" } },
    );
    fireEvent.change(screen.getByLabelText("Operating system (optional)"), {
      target: { value: "Windows 11" },
    });
    fireEvent.change(screen.getByLabelText("Location (optional)"), {
      target: { value: "Floor 3, Desk 14" },
    });
    fireEvent.change(
      screen.getByLabelText("Number of affected users (optional)"),
      { target: { value: "4" } },
    );
  }
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { level: 2, name: "Attachments" });
}

function makePng(name = "error.png"): File {
  return new File(["fake-png"], name, { type: "image/png" });
}

async function attachAndContinue(
  user: ReturnType<typeof userEvent.setup>,
  file = makePng(),
) {
  await user.upload(screen.getByLabelText("Upload files"), file);
  const step = await visibleStepSection();
  expect(within(step).getByText(file.name)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { level: 2, name: "Review Your Ticket" });
  return file;
}

async function goToReview(
  user: ReturnType<typeof userEvent.setup>,
  options: {
    includeOptionalDetails?: boolean;
    priority?: "Low" | "Medium" | "High" | "Critical";
    file?: File;
  } = {},
) {
  await fillBasicAndContinue(user, { priority: options.priority });
  await fillDetailsAndContinue(user, {
    includeOptional: options.includeOptionalDetails ?? false,
  });
  if (options.file) {
    await attachAndContinue(user, options.file);
  } else {
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByRole("heading", {
      level: 2,
      name: "Review Your Ticket",
    });
  }
}

describe("CreateTicketFlow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mocks.getCategories.mockResolvedValue(CATEGORIES);
    mocks.createTicket.mockResolvedValue(CREATED_TICKET);
    mocks.uploadTicketAttachment.mockResolvedValue(UPLOADED_ATTACHMENT);
  });

  it("renders the page header, progress indicator and Medium priority default", async () => {
    renderFlow();

    expect(
      screen.getByRole("heading", { level: 1, name: "Create Support Ticket" }),
    ).toBeInTheDocument();

    await screen.findByRole("option", { name: "Network" });

    const steps = screen.getByRole("list", { name: "Create ticket steps" });
    const items = within(steps).getAllByRole("listitem");
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "1Basic Information",
      "2Problem Details",
      "3Attachments",
      "4Review",
    ]);
    expect(items[0]).toHaveAttribute("aria-current", "step");
    expect(items[1]).not.toHaveAttribute("aria-current");

    const medium = screen.getByRole("radio", { name: "Medium" });
    expect(medium).toBeChecked();
    expect(screen.getByRole("radio", { name: "Low" })).not.toBeChecked();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      "/employee/dashboard",
    );

    await screen.findByRole("option", { name: "Network" });
    expect(
      screen.queryByRole("option", { name: "Retired category" }),
    ).not.toBeInTheDocument();

    const trigger = screen.getByRole("button", {
      name: "Priority guidance",
    });
    fireEvent(
      trigger,
      new MouseEvent("mouseenter", { bubbles: false }),
    );
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Medium is the default.",
    );
  });

  it("blocks step 1 navigation and shows field errors until basic information is valid", async () => {
    const user = userEvent.setup();
    renderFlow();

    await screen.findByRole("option", { name: "Network" });
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("Subject is required")).toBeInTheDocument();
    expect(screen.getByText("Select a category")).toBeInTheDocument();
    expect(
      screen.getByText("Describe the issue in at least 10 characters"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Basic Information" }),
    ).toBeInTheDocument();
    expect(mocks.createTicket).not.toHaveBeenCalled();

    await fillBasicAndContinue(user);
    expect(
      screen.getByRole("heading", { level: 2, name: "Problem Details" }),
    ).toBeInTheDocument();
    const steps = screen.getByRole("list", { name: "Create ticket steps" });
    expect(within(steps).getAllByRole("listitem")[1]).toHaveAttribute(
      "aria-current",
      "step",
    );
  });

  it("blocks Problem Details without a start time and shows entered values on review", async () => {
    const user = userEvent.setup();
    renderFlow();

    await fillBasicAndContinue(user, { priority: "High" });
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(
      screen.getByText("Tell us when the problem started"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Problem Details" }),
    ).toBeInTheDocument();

    await fillDetailsAndContinue(user, { includeOptional: true });
    const file = await attachAndContinue(user);

    const review = await visibleStepSection();
    expect(within(review).getByText(SUBJECT)).toBeInTheDocument();
    expect(within(review).getByText("Network")).toBeInTheDocument();
    expect(within(review).getByText("High")).toBeInTheDocument();
    expect(within(review).getByText(DESCRIPTION)).toBeInTheDocument();
    expect(
      within(review).getByText("Dell Latitude 7440"),
    ).toBeInTheDocument();
    expect(within(review).getByText("Windows 11")).toBeInTheDocument();
    expect(within(review).getByText("Floor 3, Desk 14")).toBeInTheDocument();
    expect(within(review).getByText("2026-12-18 09:00")).toBeInTheDocument();
    expect(within(review).getByText("4")).toBeInTheDocument();
    expect(within(review).getByText(file.name)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      "/employee/dashboard",
    );
  });

  it("preserves form state when moving back and forth between steps", async () => {
    const user = userEvent.setup();
    renderFlow();

    await fillBasicAndContinue(user);
    await fillDetailsAndContinue(user, { includeOptional: false });
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Problem Details" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("When did the problem start?")).toHaveValue(
      STARTED_AT,
    );
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Basic Information" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue(SUBJECT);
    expect(screen.getByLabelText("Category")).toHaveValue("3");
  });

  it("submits once on double click, uploads attachments, clears the draft and shows success", async () => {
    const user = userEvent.setup();
    let resolveCreate!: (ticket: TicketResponse) => void;
    const pendingCreate = new Promise<TicketResponse>((resolve) => {
      resolveCreate = resolve;
    });
    mocks.createTicket.mockReturnValueOnce(pendingCreate);

    renderFlow();
    const file = await (async () => {
      await fillBasicAndContinue(user);
      await fillDetailsAndContinue(user, { includeOptional: false });
      return attachAndContinue(user);
    })();

    await waitFor(() =>
      expect(sessionStorage.getItem(TICKET_DRAFT_KEY)).not.toBeNull(),
    );

    const submit = screen.getByRole("button", { name: "Submit Ticket" });
    fireEvent.click(submit);
    fireEvent.click(submit);

    expect(mocks.createTicket).toHaveBeenCalledTimes(1);
    expect(mocks.createTicket).toHaveBeenCalledWith({
      title: SUBJECT,
      description: `${DESCRIPTION}\n\n--- Problem details ---\nProblem started: 2026-12-18 09:00`,
      categoryId: 3,
      priority: "MEDIUM",
    });

    await act(async () => {
      resolveCreate(CREATED_TICKET);
    });

    expect(
      await screen.findByRole("heading", {
        name: "Ticket submitted successfully",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("SD-1042")).toBeInTheDocument();
    expect(screen.getByText(SUBJECT)).toBeInTheDocument();
    expect(screen.getByText(formatDate(CREATED_TICKET.createdAt))).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Ticket" })).toHaveAttribute(
      "href",
      "/employee/my-requests?ticket=42",
    );
    expect(screen.queryByRole("button", { name: "Submit Ticket" })).not.toBeInTheDocument();
    expect(sessionStorage.getItem(TICKET_DRAFT_KEY)).toBeNull();

    await waitFor(() =>
      expect(mocks.uploadTicketAttachment).toHaveBeenCalledWith(
        42,
        file,
        expect.any(Function),
      ),
    );
    expect(mocks.uploadTicketAttachment).toHaveBeenCalledTimes(1);
  });

  it("keeps the user on review and allows retry when ticket creation fails", async () => {
    const user = userEvent.setup();
    mocks.createTicket
      .mockRejectedValueOnce({
        status: 400,
        message: "Cannot create ticket with an inactive category",
        fieldErrors: {},
      })
      .mockResolvedValueOnce(CREATED_TICKET);

    renderFlow();
    await goToReview(user);
    await user.click(screen.getByRole("button", { name: "Submit Ticket" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Cannot create ticket with an inactive category",
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Review Your Ticket" }),
    ).toBeInTheDocument();
    expect(mocks.uploadTicketAttachment).not.toHaveBeenCalled();

    const submit = screen.getByRole("button", { name: "Submit Ticket" });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    expect(
      await screen.findByRole("heading", {
        name: "Ticket submitted successfully",
      }),
    ).toBeInTheDocument();
    expect(mocks.createTicket).toHaveBeenCalledTimes(2);
  });

  it("shows the success screen with a warning when an attachment upload fails", async () => {
    const user = userEvent.setup();
    mocks.uploadTicketAttachment.mockRejectedValueOnce({
      status: 500,
      message: "Storage unavailable",
      fieldErrors: {},
    });

    renderFlow();
    await goToReview(user, { file: makePng("screenshot.png") });
    await user.click(screen.getByRole("button", { name: "Submit Ticket" }));

    expect(
      await screen.findByRole("heading", {
        name: "Ticket submitted successfully",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "screenshot.png could not be uploaded",
    );
    expect(screen.getByText("SD-1042")).toBeInTheDocument();
  });

  it("autosaves the draft to sessionStorage and restores fields and step after remount", async () => {
    const user = userEvent.setup();
    const first = renderFlow();

    await fillBasicAndContinue(user);
    fireEvent.change(
      screen.getByLabelText("Affected device or asset (optional)"),
      { target: { value: "Draft device" } },
    );

    await waitFor(() => {
      const raw = sessionStorage.getItem(TICKET_DRAFT_KEY);
      expect(raw).not.toBeNull();
      const draft = JSON.parse(raw as string);
      expect(draft.step).toBe(2);
      expect(draft.values.subject).toBe(SUBJECT);
      expect(draft.values.affectedDevice).toBe("Draft device");
    });

    first.unmount();
    renderFlow();

    expect(
      await screen.findByRole("heading", { level: 2, name: "Problem Details" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Draft restored");
    expect(
      screen.getByLabelText("Affected device or asset (optional)"),
    ).toHaveValue("Draft device");

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(
      await screen.findByRole("heading", { level: 2, name: "Basic Information" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue(SUBJECT);
    expect(screen.getByLabelText("Category")).toHaveValue("3");
    expect(screen.getByLabelText("Description")).toHaveValue(DESCRIPTION);
  });

  it("ignores corrupt drafts and supports saving a draft explicitly", async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(TICKET_DRAFT_KEY, "{broken");
    renderFlow();

    expect(
      screen.getByRole("heading", { level: 2, name: "Basic Information" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveValue("");

    await screen.findByRole("option", { name: "Network" });
    fireEvent.change(screen.getByLabelText("Subject"), {
      target: { value: "Manual draft subject" },
    });
    await user.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Draft saved");
    const draft = JSON.parse(
      sessionStorage.getItem(TICKET_DRAFT_KEY) as string,
    );
    expect(draft.values.subject).toBe("Manual draft subject");
    expect(draft.step).toBe(1);
  });

  it("shows category loading and error states with retry", async () => {
    let resolveCategories!: (categories: CategoryResponse[]) => void;
    const pending = new Promise<CategoryResponse[]>((resolve) => {
      resolveCategories = resolve;
    });
    mocks.getCategories.mockReturnValueOnce(pending);

    renderFlow();
    const categorySelect = screen.getByLabelText("Category");
    expect(categorySelect).toBeDisabled();
    expect(
      screen.getByRole("option", { name: "Loading categories..." }),
    ).toBeInTheDocument();

    await act(async () => {
      resolveCategories(CATEGORIES);
    });
    expect(await screen.findByRole("option", { name: "Network" })).toBeInTheDocument();
    expect(categorySelect).toBeEnabled();
  });

  it("shows a category error alert and refetches on retry", async () => {
    const user = userEvent.setup();
    mocks.getCategories.mockRejectedValueOnce({
      status: 500,
      message: "Server unavailable",
      fieldErrors: {},
    });

    renderFlow();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load categories");
    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("option", { name: "Network" }),
    ).toBeInTheDocument();
    expect(mocks.getCategories).toHaveBeenCalledTimes(2);
  });

  it("shows an empty category message and disables the select when none are active", async () => {
    mocks.getCategories.mockResolvedValueOnce([CATEGORIES[2]]);
    renderFlow();

    expect(
      await screen.findByText(/No categories are available right now/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Category")).toBeDisabled();
  });
});
