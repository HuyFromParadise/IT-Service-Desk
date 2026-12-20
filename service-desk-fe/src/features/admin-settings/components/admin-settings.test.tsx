import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryResponse } from "@/types/api";
import { AdminSettings } from "./admin-settings";

const mocks = vi.hoisted(() => ({
  getCategories: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/features/admin-categories/api", () => ({
  getCategories: mocks.getCategories,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

const CATEGORIES: CategoryResponse[] = [
  {
    id: 3,
    name: "Hardware",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 4,
    name: "Network",
    description: null,
    defaultDepartmentId: null,
    defaultDepartmentName: null,
    active: true,
    createdAt: "2026-12-02T08:00:00.000Z",
  },
];

function renderSettings(extra?: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminSettings />
      {extra}
    </QueryClientProvider>,
  );
}

describe("AdminSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.getCategories.mockResolvedValue(CATEGORIES);
  });

  it("renders the four settings tabs and marks settings as browser-only", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("sd:unrelated:token", "jwt-secret-abc123");
    renderSettings();

    expect(
      screen.getByRole("heading", { level: 1, name: "System Settings" }),
    ).toBeInTheDocument();
    for (const label of ["General", "Ticket", "Notification", "Security"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    expect(
      screen.getByText(/no system settings API is available yet/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Application name")).toHaveValue(
      "IT Service Desk",
    );
    expect(screen.getByLabelText("Company name")).toHaveValue("Corporation");
    expect(screen.getByLabelText("Timezone")).toHaveValue(
      "Asia/Ho_Chi_Minh",
    );
    expect(screen.getByLabelText("Language")).toHaveValue("en");
    expect(screen.getByText("Logo preview")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Notification" }));
    const templates = screen.getByRole("region", {
      name: "Notification templates",
    });
    expect(within(templates).getByText("Ticket created")).toBeInTheDocument();
    expect(within(templates).getByText("SLA breached")).toBeInTheDocument();
    expect(within(templates).queryByRole("button")).toBeNull();
    expect(
      screen.getByText(/no notification template endpoint/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Security" }));
    expect(screen.getByText("15 minutes")).toBeInTheDocument();
    expect(screen.getByText("7 days")).toBeInTheDocument();
    expect(
      document.querySelector('input[type="password"]'),
    ).toBeNull();
    expect(document.body.textContent).not.toContain("jwt-secret-abc123");
  });

  it("formats the ticket prefix preview and validates per section", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.clear(screen.getByLabelText("Application name"));
    await user.click(screen.getByRole("tab", { name: "Ticket" }));

    const prefixInput = screen.getByLabelText("Ticket number prefix");
    expect(prefixInput).toHaveValue("TKT");
    expect(
      screen.getByTestId("ticket-prefix-preview").textContent,
    ).toMatch(/^TKT-\d{8}-A1B2C$/);

    await user.clear(prefixInput);
    await user.type(prefixInput, "sd");
    expect(prefixInput).toHaveValue("SD");
    expect(
      screen.getByTestId("ticket-prefix-preview").textContent,
    ).toMatch(/^SD-\d{8}-A1B2C$/);

    await user.clear(prefixInput);
    await user.type(prefixInput, "1");
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    expect(
      await screen.findByText(/Application name is required/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /2 fields need attention before saving/i,
    );
    expect(screen.getByRole("alert")).toHaveFocus();
    expect(screen.getByRole("tab", { name: "General" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.type(screen.getByLabelText("Application name"), "Desk");
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    expect(
      await screen.findByText(/Use 2-6 uppercase letters/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Ticket" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("validates reopen and security ranges and clears disabled reopen errors", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole("tab", { name: "Ticket" }));
    const reopenWindow = screen.getByLabelText("Reopen window (days)");
    await user.clear(reopenWindow);
    await user.type(reopenWindow, "31");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(
      await screen.findByText(/between 1 and 30 days/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("switch", { name: "Allow ticket reopening" }),
    );
    expect(reopenWindow).toBeDisabled();
    expect(screen.queryByText(/between 1 and 30 days/i)).toBeNull();

    await user.click(screen.getByRole("tab", { name: "Security" }));
    const session = screen.getByLabelText("Session timeout (minutes)");
    await user.clear(session);
    await user.type(session, "4");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(
      await screen.findByText(/Session timeout must be a whole number/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks before saving, persists locally and guards dirty navigation", async () => {
    const user = userEvent.setup();
    const { unmount } = renderSettings(
      <a href="/admin/dashboard">Dashboard link</a>,
    );

    const company = screen.getByLabelText("Company name");
    await user.clear(company);
    await user.type(company, "Acme Corp");

    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(true);

    await user.click(screen.getByRole("link", { name: "Dashboard link" }));
    expect(
      await screen.findByRole("dialog", { name: "Leave without saving?" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stay on page" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mocks.push).not.toHaveBeenCalled();

    await user.click(screen.getByRole("link", { name: "Dashboard link" }));
    const leaveDialog = await screen.findByRole("dialog", {
      name: "Leave without saving?",
    });
    await user.click(
      within(leaveDialog).getByRole("button", { name: "Leave page" }),
    );
    expect(mocks.push).toHaveBeenCalledWith("/admin/dashboard");

    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const saveDialog = await screen.findByRole("dialog", {
      name: "Save system settings?",
    });
    expect(saveDialog).toHaveTextContent(/General/i);
    expect(saveDialog).toHaveTextContent(/browser only/i);
    await user.click(within(saveDialog).getByRole("button", { name: "Cancel" }));
    expect(window.localStorage.getItem("servicedesk.admin-settings.v1")).toBeNull();
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const confirmDialog = await screen.findByRole("dialog", {
      name: "Save system settings?",
    });
    await user.click(
      within(confirmDialog).getByRole("button", { name: "Save changes" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Settings saved in this browser",
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Settings saved in this browser",
    );
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    const stored = JSON.parse(
      window.localStorage.getItem("servicedesk.admin-settings.v1") ?? "{}",
    );
    expect(stored.general.companyName).toBe("Acme Corp");
    expect(JSON.stringify(stored)).not.toMatch(/token|secret|passwordValue/i);

    const afterSave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(afterSave);
    expect(afterSave.defaultPrevented).toBe(false);

    unmount();
    renderSettings();
    expect(screen.getByLabelText("Company name")).toHaveValue("Acme Corp");
  });

  it("discards unsaved changes and restores the saved baseline", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderSettings();

    const logoInput = screen.getByLabelText("Upload logo file");
    await user.upload(
      logoInput,
      new File(["bad"], "logo.gif", { type: "image/gif" }),
    );
    expect(
      await screen.findByText("Logo must be a PNG, JPG, or WebP image."),
    ).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Application name"));
    await user.type(screen.getByLabelText("Application name"), "A");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(
      await screen.findByText(/Application name must be at least 2/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset changes" }));

    expect(screen.getByLabelText("Application name")).toHaveValue(
      "IT Service Desk",
    );
    expect(screen.queryByText("Unsaved changes")).toBeNull();
    expect(
      screen.queryByText("Logo must be a PNG, JPG, or WebP image."),
    ).toBeNull();
    expect(
      screen.queryByText(/Application name must be at least 2/i),
    ).toBeNull();
  });

  it("validates and previews an uploaded logo in the browser", async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderSettings();

    const input = screen.getByLabelText("Upload logo file");
    await user.upload(
      input,
      new File(["bad"], "logo.gif", { type: "image/gif" }),
    );
    expect(
      await screen.findByText("Logo must be a PNG, JPG, or WebP image."),
    ).toBeInTheDocument();

    await user.upload(
      input,
      new File(["png"], "logo.png", { type: "image/png" }),
    );
    const preview = await screen.findByRole("img", { name: "Logo preview" });
    expect(preview.getAttribute("src")).toMatch(/^data:image\/png;base64,/);

    await user.click(screen.getByRole("button", { name: "Remove logo" }));
    expect(
      screen.queryByRole("img", { name: "Logo preview" }),
    ).toBeNull();
  });

  it("shows category loading and empty states", async () => {
    const user = userEvent.setup();
    let resolveCategories: (value: CategoryResponse[]) => void = () => {};
    mocks.getCategories.mockImplementationOnce(
      () =>
        new Promise<CategoryResponse[]>((resolve) => {
          resolveCategories = resolve;
        }),
    );
    renderSettings();

    await user.click(screen.getByRole("tab", { name: "Ticket" }));
    expect(screen.getByText(/Loading categories/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Default category")).toBeDisabled();

    resolveCategories([]);
    expect(
      await screen.findByText(/No active categories are available/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Default category")).toBeEnabled();
  });

  it("shows a retryable category error state", async () => {
    const user = userEvent.setup();
    mocks.getCategories.mockRejectedValueOnce(new Error("Categories down"));
    renderSettings();

    await user.click(screen.getByRole("tab", { name: "Ticket" }));
    expect(
      await screen.findByText(/Could not load categories/i),
    ).toBeInTheDocument();

    mocks.getCategories.mockResolvedValueOnce(CATEGORIES);
    await user.click(screen.getByRole("button", { name: "Retry categories" }));
    expect(
      await screen.findByRole("option", { name: "Hardware" }),
    ).toBeInTheDocument();
  });

  it("rejects saving when the selected default category is no longer active", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      "servicedesk.admin-settings.v1",
      JSON.stringify({
        ticket: { defaultCategoryId: "99" },
      }),
    );
    renderSettings();

    await user.click(screen.getByRole("tab", { name: "Ticket" }));
    expect(
      screen.getByRole("option", { name: /Category #99 \(unavailable\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/selected category is no longer active/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save settings" }));
    expect(
      await screen.findByText(/no longer active\. Choose another category/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("persists notification and security drafts after confirmation", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole("tab", { name: "Notification" }));
    await user.click(
      screen.getByRole("switch", { name: "Email notifications" }),
    );
    await user.click(screen.getByRole("tab", { name: "Security" }));
    const session = screen.getByLabelText("Session timeout (minutes)");
    await user.clear(session);
    await user.type(session, "45");

    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Save system settings?",
    });
    expect(dialog).toHaveTextContent(/Notification/i);
    expect(dialog).toHaveTextContent(/Security/i);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalled();
    });
    const stored = JSON.parse(
      window.localStorage.getItem("servicedesk.admin-settings.v1") ?? "{}",
    );
    expect(stored.notification.emailEnabled).toBe(false);
    expect(stored.security.sessionTimeoutMinutes).toBe("45");
  });

  it("shows an error and keeps the draft dirty when local storage fails", async () => {
    const user = userEvent.setup();
    renderSettings();
    const company = screen.getByLabelText("Company name");
    await user.clear(company);
    await user.type(company, "No Storage Corp");

    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });

    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Save system settings?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /could not save settings/i,
    );
    expect(mocks.toastError).toHaveBeenCalled();
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    setItem.mockRestore();
  });
});
