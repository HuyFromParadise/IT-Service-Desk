import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditLogResponse, UserDetailResponse } from "@/types/api";
import { AdminAuditLogs } from "./admin-audit-logs";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { pathname: "/admin/audit-logs", search: "" };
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
  getAuditLogs: vi.fn(),
  getAdminUsers: vi.fn(),
}));

vi.mock("../api", () => ({
  getAuditLogs: mocks.getAuditLogs,
}));

vi.mock("@/features/admin-users/api", () => ({
  getAdminUsers: mocks.getAdminUsers,
}));

const USERS: UserDetailResponse[] = [
  {
    id: 1,
    fullName: "Admin One",
    email: "admin@company.com",
    status: "ACTIVE",
    departmentId: null,
    departmentName: null,
    roles: ["ROLE_ADMIN"],
  },
  {
    id: 2,
    fullName: "Ada Lovelace",
    email: "ada@company.com",
    status: "ACTIVE",
    departmentId: 7,
    departmentName: "IT Operations",
    roles: ["ROLE_AGENT"],
  },
];

const LOGS: AuditLogResponse[] = [
  {
    id: 10,
    userId: 1,
    action: "USER_STATUS_CHANGED",
    entityType: "User",
    entityId: 2,
    oldValue: "ACTIVE",
    newValue: "INACTIVE",
    ipAddress: "10.0.0.1",
    createdAt: "2026-12-19T09:00:00.000Z",
  },
  {
    id: 11,
    userId: null,
    action: "TICKET_CREATED",
    entityType: "Ticket",
    entityId: 42,
    oldValue: null,
    newValue: "SD-1042",
    ipAddress: "SYSTEM",
    createdAt: "2026-12-18T09:00:00.000Z",
  },
  {
    id: 12,
    userId: 2,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: 2,
    oldValue: null,
    newValue: null,
    ipAddress: "10.0.0.9",
    createdAt: "2026-12-17T23:30:00.000Z",
  },
  {
    id: 13,
    userId: 99,
    action: "USER_ROLES_CHANGED",
    entityType: "User",
    entityId: 5,
    oldValue: "ROLE_EMPLOYEE",
    newValue: "ROLE_EMPLOYEE,ROLE_AGENT",
    ipAddress: "10.0.0.3",
    createdAt: "2026-12-16T12:00:00.000Z",
  },
];

function renderLogs() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AdminAuditLogs />
    </QueryClientProvider>,
  );
}

function logsTable() {
  return screen.getByRole("table", { name: "audit logs" });
}

async function waitForLog(id: number) {
  const table = await screen.findByRole("table", { name: "audit logs" });
  return within(table).findByRole("button", { name: `View audit log ${id}` });
}

function rowFor(id: number) {
  return within(logsTable())
    .getByRole("button", { name: `View audit log ${id}` })
    .closest("tr") as HTMLElement;
}

describe("AdminAuditLogs", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    nav.state.search = "";
    mocks.getAuditLogs.mockResolvedValue(LOGS);
    mocks.getAdminUsers.mockResolvedValue(USERS);
  });

  it("renders the read-only audit table with resolved users, actions and systems", async () => {
    renderLogs();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Activity Logs" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/read-only/i);
    expect(screen.getByRole("note")).toHaveTextContent(
      /applies action and date filters in your browser/i,
    );

    await waitForLog(10);
    const table = logsTable();
    for (const header of [
      "Timestamp",
      "User",
      "Action",
      "Entity Type",
      "Entity ID",
      "Description",
      "IP Address",
      "Actions",
    ]) {
      expect(
        within(table).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    const statusRow = rowFor(10);
    expect(within(statusRow).getByText("Admin One")).toBeInTheDocument();
    expect(within(statusRow).getByText("User Status Changed")).toBeInTheDocument();
    expect(within(statusRow).getByText("User")).toBeInTheDocument();
    expect(within(statusRow).getByText("2")).toBeInTheDocument();
    expect(within(statusRow).getByText("ACTIVE -> INACTIVE")).toBeInTheDocument();
    expect(within(statusRow).getByText("10.0.0.1")).toBeInTheDocument();
    expect(within(statusRow).getByText(/Dec 19, 2026/)).toBeInTheDocument();

    const systemRow = rowFor(11);
    expect(within(systemRow).getByText("System")).toBeInTheDocument();
    expect(within(systemRow).getByText("Ticket Created")).toBeInTheDocument();
    expect(within(systemRow).getByText("SD-1042")).toBeInTheDocument();

    expect(within(rowFor(13)).getByText("User #99")).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /delete/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /edit/i }),
    ).not.toBeInTheDocument();
  });

  it("filters by user, action, entity and date range client-side", async () => {
    const user = userEvent.setup();
    renderLogs();
    await waitForLog(10);

    await user.selectOptions(screen.getByLabelText("User"), "system");
    await waitFor(() => {
      expect(within(logsTable()).queryByText("Admin One")).toBeNull();
    });
    expect(within(logsTable()).getByText("System")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => {
      expect(within(logsTable()).queryByText("Admin One")).not.toBeNull();
    });

    await user.selectOptions(screen.getByLabelText("Action Type"), "USER_LOGIN");
    await waitFor(() => {
      expect(within(logsTable()).queryByText("Admin One")).toBeNull();
    });
    expect(within(logsTable()).getByText("Ada Lovelace")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await user.selectOptions(screen.getByLabelText("Entity Type"), "Ticket");
    await waitFor(() => {
      expect(within(logsTable()).queryByText("Admin One")).toBeNull();
    });
    expect(within(logsTable()).getByText("Ticket Created")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    await user.type(screen.getByLabelText("Entity ID"), "2");
    await waitFor(() => {
      expect(within(logsTable()).queryByText("Ticket Created")).toBeNull();
    });
    expect(within(logsTable()).getByText("User Status Changed")).toBeInTheDocument();
    expect(within(logsTable()).getByText("User Login")).toBeInTheDocument();
    expect(within(logsTable()).queryByText("User Roles Changed")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-12-18" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-12-18" },
    });
    await waitFor(() => {
      expect(within(logsTable()).queryByText("Admin One")).toBeNull();
    });
    expect(within(logsTable()).getByText("Ticket Created")).toBeInTheDocument();
    expect(within(logsTable()).queryByText("User Login")).toBeNull();
  });

  it("opens a read-only detail drawer with user info and value diff", async () => {
    const user = userEvent.setup();
    renderLogs();
    await user.click(await waitForLog(10));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Audit Log Details" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("heading", { name: "User Information" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("heading", { name: "Action Description" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("heading", { name: "Value Changes" }),
    ).toBeInTheDocument();

    expect(within(dialog).getByText("Admin One")).toBeInTheDocument();
    expect(within(dialog).getByText("admin@company.com")).toBeInTheDocument();
    expect(within(dialog).getByText("10.0.0.1")).toBeInTheDocument();
    expect(
      within(dialog).getByText("User Status Changed (USER_STATUS_CHANGED)"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Dec 19, 2026/),
    ).toBeInTheDocument();

    const diffTable = within(dialog).getByRole("table", {
      name: "Audit value changes",
    });
    for (const header of [
      "Field",
      "Previous Values",
      "New Values",
      "Change",
    ]) {
      expect(
        within(diffTable).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    const diffRow = within(diffTable).getByText("Value").closest("tr") as HTMLElement;
    expect(within(diffRow).getByText("ACTIVE")).toBeInTheDocument();
    expect(within(diffRow).getByText("INACTIVE")).toBeInTheDocument();
    expect(within(diffRow).getByText("Changed")).toBeInTheDocument();

    expect(
      within(dialog).getByRole("link", { name: "View User #2" }),
    ).toHaveAttribute("href", "/admin/users/2");
    expect(
      within(dialog).queryByRole("button", { name: /delete|edit/i }),
    ).not.toBeInTheDocument();
  });

  it("renders added and removed diff fields distinctly", async () => {
    const user = userEvent.setup();
    mocks.getAuditLogs.mockResolvedValueOnce([
      {
        id: 20,
        userId: 1,
        action: "USER_ROLES_CHANGED",
        entityType: "User",
        entityId: 5,
        oldValue: JSON.stringify({
          role: "EMPLOYEE",
          active: true,
        }),
        newValue: JSON.stringify({
          role: "AGENT",
          departmentName: "IT Operations",
        }),
        ipAddress: "10.0.0.5",
        createdAt: "2026-12-15T12:00:00.000Z",
      },
    ]);
    renderLogs();
    await user.click(await waitForLog(20));

    const dialog = await screen.findByRole("dialog");
    const diffTable = within(dialog).getByRole("table", {
      name: "Audit value changes",
    });

    const roleRow = within(diffTable).getByText("Role").closest("tr") as HTMLElement;
    expect(roleRow).toHaveAttribute("data-change", "changed");
    expect(within(roleRow).getByText("EMPLOYEE")).toBeInTheDocument();
    expect(within(roleRow).getByText("AGENT")).toBeInTheDocument();
    expect(within(roleRow).getByText("Changed")).toBeInTheDocument();

    const removedRow = within(diffTable)
      .getByText("Active")
      .closest("tr") as HTMLElement;
    expect(removedRow).toHaveAttribute("data-change", "removed");
    expect(within(removedRow).getByText("true")).toBeInTheDocument();
    expect(within(removedRow).getByText("—")).toBeInTheDocument();
    expect(within(removedRow).getByText("Removed")).toBeInTheDocument();

    const addedRow = within(diffTable)
      .getByText("Department Name")
      .closest("tr") as HTMLElement;
    expect(addedRow).toHaveAttribute("data-change", "added");
    expect(within(addedRow).getByText("—")).toBeInTheDocument();
    expect(within(addedRow).getByText("IT Operations")).toBeInTheDocument();
    expect(within(addedRow).getByText("Added")).toBeInTheDocument();
  });

  it("renders a ticket related-entity link and handles entries without changes", async () => {
    const user = userEvent.setup();
    renderLogs();
    await user.click(await waitForLog(11));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("link", { name: "View Ticket #42" }),
    ).toHaveAttribute("href", "/admin/tickets?ticket=42");
    expect(within(dialog).getAllByText("SD-1042").length).toBeGreaterThan(0);
    expect(
      within(dialog).getByRole("button", { name: "Close" }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    await user.click(await waitForLog(12));
    const loginDialog = await screen.findByRole("dialog");
    expect(
      within(loginDialog).getByText("No value changes recorded for this entry."),
    ).toBeInTheDocument();
  });

  it("shows an empty state when no audit logs exist", async () => {
    mocks.getAuditLogs.mockResolvedValueOnce([]);
    renderLogs();

    expect(await screen.findByText("No audit logs yet")).toBeInTheDocument();
  });

  it("keeps logs visible with a warning when the user directory fails", async () => {
    const user = userEvent.setup();
    mocks.getAdminUsers.mockRejectedValueOnce({
      status: 500,
      message: "Users service unavailable",
      fieldErrors: {},
    });
    renderLogs();

    expect(
      await screen.findByText(/User directory unavailable/i),
    ).toBeInTheDocument();
    await waitForLog(10);
    expect(within(rowFor(10)).getByText("User #1")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Retry user directory" }),
    );
    await waitFor(() => {
      expect(within(rowFor(10)).getByText("Admin One")).toBeInTheDocument();
      expect(screen.queryByText(/User directory unavailable/i)).toBeNull();
    });
  });

  it("shows an error state and retries loading audit logs", async () => {
    const user = userEvent.setup();
    mocks.getAuditLogs.mockRejectedValueOnce({
      status: 500,
      message: "Audit service unavailable",
      fieldErrors: {},
    });
    renderLogs();

    expect(
      await screen.findByText("Could not load audit logs"),
    ).toBeInTheDocument();
    expect(screen.getByText("Audit service unavailable")).toBeInTheDocument();

    mocks.getAuditLogs.mockResolvedValue(LOGS);
    await user.click(screen.getByRole("button", { name: "Try again" }));

    await waitForLog(10);
  });
});
