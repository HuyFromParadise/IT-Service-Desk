import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TicketResponse } from "@/types/api";
import { TicketTable } from "./ticket-table";

function ticket(id: number, overrides: Partial<TicketResponse> = {}): TicketResponse {
  return {
    id,
    ticketNumber: `SD-${1000 + id}`,
    title: `Subject ${id}`,
    description: "Details",
    categoryId: 1,
    categoryName: "Network",
    priority: "HIGH",
    status: "OPEN",
    createdById: 7,
    createdByName: "Ada Lovelace",
    assignedToId: 11,
    assignedToName: "Grace Hopper",
    departmentId: 1,
    departmentName: "IT",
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

const ROWS = [
  ticket(1),
  ticket(2, {
    priority: "LOW",
    status: "IN_PROGRESS",
    slaStatus: "BREACHED",
    slaDueAt: null,
  }),
];

describe("TicketTable", () => {
  it("renders the shared agent column set with badges and links", () => {
    render(
      <TicketTable
        data={ROWS}
        caption="Assigned tickets"
        detailHref={(row) => `/agent/my-tickets?ticket=${row.id}`}
      />,
    );

    const table = screen.getByRole("table");
    const withinTable = within(table);

    for (const header of [
      "Ticket Number",
      "Subject",
      "Category",
      "Priority",
      "Status",
      "Created At",
      "SLA Deadline",
      "SLA Status",
    ]) {
      expect(withinTable.getByRole("columnheader", { name: new RegExp(`^${header}`) })).toBeInTheDocument();
    }
    expect(withinTable.queryByRole("columnheader", { name: /Created By/ })).toBeNull();

    expect(
      withinTable.getByRole("link", { name: "SD-1001" }),
    ).toHaveAttribute("href", "/agent/my-tickets?ticket=1");
    expect(withinTable.getByText("High")).toBeInTheDocument();
    expect(withinTable.getByText("Open")).toBeInTheDocument();
    expect(withinTable.getByText("On Track")).toBeInTheDocument();
    expect(withinTable.getAllByText("Dec 17, 2026")).toHaveLength(2);
    expect(withinTable.getByText("Dec 20, 2026")).toBeInTheDocument();
    expect(withinTable.getByText("—")).toBeInTheDocument();
  });

  it("adds the Created By column when requested", () => {
    render(
      <TicketTable
        data={ROWS}
        caption="Assigned tickets"
        detailHref={(row) => `/agent/my-tickets?ticket=${row.id}`}
        showCreatedBy
      />,
    );

    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("columnheader", { name: /Created By/ }),
    ).toBeInTheDocument();
    expect(within(table).getAllByText("Ada Lovelace")).toHaveLength(2);
  });

  it("emits sort changes for priority and SLA deadline columns", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <TicketTable
        data={ROWS}
        caption="Assigned tickets"
        detailHref={(row) => `/agent/my-tickets?ticket=${row.id}`}
        sort={{ sortBy: "priority", direction: "ASC" }}
        onSortChange={onSortChange}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Priority/ }));
    await user.click(screen.getByRole("button", { name: /SLA Deadline/ }));

    expect(onSortChange).toHaveBeenNthCalledWith(1, "priority");
    expect(onSortChange).toHaveBeenNthCalledWith(2, "slaDueAt");
    expect(
      screen.getByRole("columnheader", { name: /Priority/ }),
    ).toHaveAttribute("aria-sort", "ascending");
  });

  it("renders row actions and an empty state", () => {
    const { rerender } = render(
      <TicketTable
        data={ROWS}
        caption="Assigned tickets"
        detailHref={(row) => `/agent/my-tickets?ticket=${row.id}`}
        rowActions={(row) => (
          <a href={`/agent/my-tickets?ticket=${row.id}`}>View {row.id}</a>
        )}
        actionsHeader="Actions"
      />,
    );

    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
    expect(within(table).getByRole("link", { name: "View 1" })).toBeInTheDocument();

    rerender(
      <TicketTable
        data={[]}
        caption="Assigned tickets"
        detailHref={(row) => `/agent/my-tickets?ticket=${row.id}`}
        empty={<p>No tickets assigned</p>}
      />,
    );
    expect(screen.getByText("No tickets assigned")).toBeInTheDocument();
  });
});
