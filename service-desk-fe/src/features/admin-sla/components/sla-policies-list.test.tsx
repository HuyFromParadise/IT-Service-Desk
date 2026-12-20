import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SlaPolicyRequest, SlaPolicyResponse } from "@/types/api";
import { SlaPoliciesList } from "./sla-policies-list";

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { pathname: "/admin/sla", search: "" };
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
  getSlaPolicies: vi.fn(),
  createSlaPolicy: vi.fn(),
  updateSlaPolicy: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("../api", () => ({
  getSlaPolicies: mocks.getSlaPolicies,
  createSlaPolicy: mocks.createSlaPolicy,
  updateSlaPolicy: mocks.updateSlaPolicy,
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const POLICIES: SlaPolicyResponse[] = [
  {
    id: 1,
    name: "Critical 24/7",
    priority: "CRITICAL",
    firstResponseMinutes: 15,
    resolutionMinutes: 240,
    active: true,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  },
  {
    id: 2,
    name: "High priority",
    priority: "HIGH",
    firstResponseMinutes: 60,
    resolutionMinutes: 480,
    active: true,
    createdAt: "2026-12-02T08:00:00.000Z",
    updatedAt: "2026-12-02T08:00:00.000Z",
  },
  {
    id: 3,
    name: "Legacy low",
    priority: "LOW",
    firstResponseMinutes: 480,
    resolutionMinutes: 1440,
    active: false,
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
  },
];

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SlaPoliciesList />
    </QueryClientProvider>,
  );
}

function policiesTable() {
  return screen.getByRole("table", { name: "SLA policies" });
}

async function waitForRow(name: string) {
  const table = await screen.findByRole("table", { name: "SLA policies" });
  return within(table).findByText(name);
}

function rowFor(name: string) {
  return within(policiesTable()).getByText(name).closest("tr") as HTMLElement;
}

describe("SlaPoliciesList", () => {
  let serverPolicies: SlaPolicyResponse[];

  beforeEach(() => {
    vi.resetAllMocks();
    nav.state.search = "";
    serverPolicies = POLICIES.map((policy) => ({ ...policy }));
    mocks.getSlaPolicies.mockImplementation(() =>
      Promise.resolve(serverPolicies.map((policy) => ({ ...policy }))),
    );
    mocks.createSlaPolicy.mockImplementation((payload: SlaPolicyRequest) => {
      const created: SlaPolicyResponse = {
        id: 99,
        ...payload,
        active: payload.active ?? true,
        createdAt: "2026-12-20T08:00:00.000Z",
        updatedAt: "2026-12-20T08:00:00.000Z",
      };
      serverPolicies = [...serverPolicies, created];
      return Promise.resolve(created);
    });
    mocks.updateSlaPolicy.mockImplementation(
      (id: number, payload: SlaPolicyRequest) => {
        const index = serverPolicies.findIndex((policy) => policy.id === id);
        const updated = {
          ...serverPolicies[index],
          ...payload,
          active: payload.active ?? serverPolicies[index].active,
          updatedAt: "2026-12-20T09:00:00.000Z",
        };
        serverPolicies[index] = updated;
        return Promise.resolve(updated);
      },
    );
  });

  it("renders summary cards, policy columns, durations, fixed calendar note and actions without delete", async () => {
    renderList();

    expect(
      await screen.findByRole("heading", { level: 1, name: "SLA Policies" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create Policy" }),
    ).toBeInTheDocument();

    await waitForRow("Critical 24/7");
    const summary = screen.getByRole("region", { name: "SLA policy summary" });
    expect(within(summary).getByText("Total Policies")).toBeInTheDocument();
    expect(within(summary).getByText("Covered Priorities")).toBeInTheDocument();
    expect(within(summary).getByText("3 / 4")).toBeInTheDocument();

    const note = screen.getByRole("note");
    expect(note).toHaveTextContent(/08:30/i);
    expect(note).toHaveTextContent(/not persisted per policy/i);

    const table = await screen.findByRole("table", { name: "SLA policies" });
    for (const header of [
      "Policy Name",
      "Priority",
      "First Response Time",
      "Resolution Time",
      "Business Hours Policy",
      "Status",
      "Created Date",
      "Actions",
    ]) {
      expect(
        within(table).getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }

    const critical = rowFor("Critical 24/7");
    expect(within(critical).getByText("Critical")).toBeInTheDocument();
    expect(within(critical).getByText("15 minutes")).toBeInTheDocument();
    expect(within(critical).getByText("4 hours")).toBeInTheDocument();
    expect(
      within(critical).getByText("24/7 (Critical override)"),
    ).toBeInTheDocument();
    expect(
      within(critical).getByRole("button", { name: "Edit Critical 24/7" }),
    ).toBeInTheDocument();
    expect(
      within(critical).getByRole("button", {
        name: "Deactivate Critical 24/7",
      }),
    ).toBeInTheDocument();

    const low = rowFor("Legacy low");
    expect(within(low).getByText("Inactive")).toBeInTheDocument();
    expect(
      within(low).getByRole("button", { name: "Activate Legacy low" }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /delete/i }),
    ).not.toBeInTheDocument();
  });

  it("creates a policy with duration previews and read-only backend calendar fields", async () => {
    const user = userEvent.setup();
    renderList();

    await waitForRow("Critical 24/7");
    await user.click(screen.getByRole("button", { name: "Create Policy" }));

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Create SLA Policy" }),
    ).toBeInTheDocument();

    const reference = within(dialog).getByRole("group", {
      name: "Fixed backend calendar reference (read-only, not persisted)",
    });
    expect(within(reference).getByText(/08:30–17:30/)).toBeInTheDocument();
    expect(within(reference).getByText("Monday–Friday")).toBeInTheDocument();
    expect(
      within(reference).getByText("Jan 1, Apr 30, May 1, Sep 2 (2026)"),
    ).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText("Policy Name"),
      "Evening policy",
    );
    await user.selectOptions(within(dialog).getByLabelText("Priority"), "MEDIUM");
    await user.type(
      within(dialog).getByLabelText("First Response Time"),
      "30m",
    );
    await user.type(within(dialog).getByLabelText("Resolution Time"), "1d 4h");

    expect(
      within(dialog).getByText("30 minutes (30 minutes)"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("1 day 4 hours (1680 minutes)"),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Create Policy" }),
    );

    await waitFor(() => {
      expect(mocks.createSlaPolicy).toHaveBeenCalledWith({
        name: "Evening policy",
        priority: "MEDIUM",
        firstResponseMinutes: 30,
        resolutionMinutes: 1680,
        active: true,
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("SLA policy created");
    await waitFor(() => {
      expect(rowFor("Evening policy")).toBeInTheDocument();
    });
  });

  it("blocks invalid durations and duplicate priorities before submitting", async () => {
    const user = userEvent.setup();
    renderList();

    await waitForRow("Critical 24/7");
    await user.click(screen.getByRole("button", { name: "Create Policy" }));

    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Policy Name"), "Too short");
    await user.selectOptions(within(dialog).getByLabelText("Priority"), "MEDIUM");
    await user.type(within(dialog).getByLabelText("First Response Time"), "2h");
    await user.type(within(dialog).getByLabelText("Resolution Time"), "1h");
    await user.click(
      within(dialog).getByRole("button", { name: "Create Policy" }),
    );

    expect(
      await within(dialog).findByText(/resolution time must be greater than or equal/i),
    ).toBeInTheDocument();
    expect(mocks.createSlaPolicy).not.toHaveBeenCalled();

    await user.selectOptions(
      within(dialog).getByLabelText("Priority"),
      "CRITICAL",
    );
    expect(
      within(dialog).getByText(/already exists/i),
    ).toBeInTheDocument();
    expect(mocks.createSlaPolicy).not.toHaveBeenCalled();
  });

  it("edits an existing policy with prefilled values and PUT payload", async () => {
    const user = userEvent.setup();
    renderList();

    await waitForRow("Critical 24/7");
    await user.click(
      within(rowFor("Critical 24/7")).getByRole("button", {
        name: "Edit Critical 24/7",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Edit SLA Policy" }),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Policy Name")).toHaveValue(
      "Critical 24/7",
    );
    expect(within(dialog).getByLabelText("First Response Time")).toHaveValue(
      "15m",
    );
    expect(within(dialog).getByLabelText("Resolution Time")).toHaveValue("4h");

    const resolution = within(dialog).getByLabelText("Resolution Time");
    await user.clear(resolution);
    await user.type(resolution, "5h");
    await user.click(
      within(dialog).getByRole("button", { name: "Save Changes" }),
    );

    await waitFor(() => {
      expect(mocks.updateSlaPolicy).toHaveBeenCalledWith(1, {
        name: "Critical 24/7",
        priority: "CRITICAL",
        firstResponseMinutes: 15,
        resolutionMinutes: 300,
        active: true,
      });
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("SLA policy updated");
  });

  it("deactivates a policy through PUT confirmation with the full payload", async () => {
    const user = userEvent.setup();
    renderList();

    await waitForRow("High priority");
    await user.click(
      within(rowFor("High priority")).getByRole("button", {
        name: "Deactivate High priority",
      }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "Deactivate SLA policy?" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/New tickets and priority changes/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Existing ticket SLA deadlines are not changed/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    await waitFor(() => {
      expect(mocks.updateSlaPolicy).toHaveBeenCalledWith(2, {
        name: "High priority",
        priority: "HIGH",
        firstResponseMinutes: 60,
        resolutionMinutes: 480,
        active: false,
      });
    });
    await waitFor(() => {
      expect(
        within(rowFor("High priority")).getByText("Inactive"),
      ).toBeInTheDocument();
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("SLA policy deactivated");
  });

  it("shows mapped server errors inside the form", async () => {
    const user = userEvent.setup();
    mocks.updateSlaPolicy.mockRejectedValueOnce({
      status: 400,
      message: "Another SLA policy already exists for priority: HIGH",
      fieldErrors: {},
    });
    renderList();

    await waitForRow("High priority");
    await user.click(
      within(rowFor("High priority")).getByRole("button", {
        name: "Edit High priority",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "Save Changes" }),
    );

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        "Another SLA policy already exists for priority: HIGH",
      );
    });
    expect(
      await within(dialog).findByText(
        "Another SLA policy already exists for priority: HIGH",
      ),
    ).toBeInTheDocument();
  });

  it("filters policies by status and resets filters", async () => {
    const user = userEvent.setup();
    renderList();

    await waitForRow("Critical 24/7");
    await user.selectOptions(screen.getByLabelText("Status"), "INACTIVE");

    await waitFor(() => {
      expect(within(policiesTable()).queryByText("Critical 24/7")).toBeNull();
    });
    expect(within(policiesTable()).getByText("Legacy low")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Status"), "");
    await waitFor(() => {
      expect(within(policiesTable()).getByText("Critical 24/7")).toBeInTheDocument();
    });
  });

  it("shows an empty state when no policies exist", async () => {
    mocks.getSlaPolicies.mockResolvedValueOnce([]);
    renderList();

    expect(await screen.findByText("No SLA policies yet")).toBeInTheDocument();
  });

  it("shows an error state and retries loading policies", async () => {
    const user = userEvent.setup();
    mocks.getSlaPolicies.mockRejectedValueOnce({
      status: 500,
      message: "SLA service unavailable",
      fieldErrors: {},
    });
    renderList();

    expect(
      await screen.findByText("Could not load SLA policies"),
    ).toBeInTheDocument();
    expect(screen.getByText("SLA service unavailable")).toBeInTheDocument();

    mocks.getSlaPolicies.mockImplementation(() =>
      Promise.resolve(serverPolicies.map((policy) => ({ ...policy }))),
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("table", { name: "SLA policies" }),
    ).toBeInTheDocument();
  });
});
