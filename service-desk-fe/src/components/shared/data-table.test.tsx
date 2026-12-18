import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn } from "./data-table";

interface Row {
  id: string;
  title: string;
  status: string;
}

const COLUMNS: DataTableColumn<Row>[] = [
  { id: "title", header: "Title", sortable: true, cell: (row) => row.title },
  { id: "status", header: "Status", cell: (row) => row.status },
];

const ROWS: Row[] = [
  { id: "t-1", title: "VPN is down", status: "Open" },
  { id: "t-2", title: "New laptop", status: "New" },
];

const baseProps = {
  columns: COLUMNS,
  data: ROWS,
  getRowId: (row: Row) => row.id,
  caption: "Tickets",
};

describe("DataTable", () => {
  it("renders the caption, headers and cell values", () => {
    render(<DataTable {...baseProps} />);

    const table = screen.getByRole("table", { name: "Tickets" });
    expect(table).toBeInTheDocument();
    expect(
      within(table).getByRole("columnheader", { name: "Title" }),
    ).toBeInTheDocument();
    expect(within(table).getByText("VPN is down")).toBeInTheDocument();
    expect(within(table).getByText("New laptop")).toBeInTheDocument();
  });

  it("makes the scrollable table region keyboard focusable", () => {
    render(<DataTable {...baseProps} />);

    const table = screen.getByRole("table", { name: "Tickets" });
    expect(table.parentElement).toHaveAttribute("tabindex", "0");
  });

  it("exposes sorting state and requests a sort on click", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    render(
      <DataTable
        {...baseProps}
        sort={{ sortBy: "title", direction: "ASC" }}
        onSortChange={onSortChange}
      />,
    );

    const header = screen.getByRole("columnheader", { name: /Title/ });
    expect(header).toHaveAttribute("aria-sort", "ascending");

    await user.click(screen.getByRole("button", { name: /Title/ }));
    expect(onSortChange).toHaveBeenCalledWith("title");

    expect(
      screen.getByRole("columnheader", { name: "Status" }),
    ).toHaveAttribute("aria-sort", "none");
  });

  it("renders a loading status instead of rows", () => {
    render(<DataTable {...baseProps} data={[]} loading rowsToLoad={3} />);

    expect(
      screen.getByRole("status", { name: "Loading Tickets" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("VPN is down")).not.toBeInTheDocument();
  });

  it("renders the empty slot when there are no rows", () => {
    render(
      <DataTable
        {...baseProps}
        data={[]}
        empty={<p>No tickets match your filters.</p>}
      />,
    );

    expect(screen.getByText("No tickets match your filters.")).toBeInTheDocument();
  });

  it("renders the error slot with retry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <DataTable
        {...baseProps}
        data={[]}
        error="The server did not respond."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The server did not respond.",
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders row actions with an accessible header", () => {
    render(
      <DataTable
        {...baseProps}
        rowActions={(row) => (
          <button type="button">Manage {row.title}</button>
        )}
      />,
    );

    const table = screen.getByRole("table", { name: "Tickets" });
    expect(
      within(table).getByRole("columnheader", { name: "Actions" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("button", { name: "Manage VPN is down" }),
    ).toBeInTheDocument();
  });

  it("renders a mobile card fallback with the same values", () => {
    const { container } = render(
      <DataTable
        {...baseProps}
        mobileTitle={(row) => row.title}
        rowActions={(row) => <button type="button">Open {row.title}</button>}
      />,
    );

    const cards = container.querySelector('[data-slot="data-table-cards"]');
    expect(cards).not.toBeNull();
    expect(within(cards as HTMLElement).getByText("VPN is down")).toBeInTheDocument();
    expect(
      within(cards as HTMLElement).getAllByText("Status"),
    ).toHaveLength(ROWS.length);
    expect(
      within(cards as HTMLElement).getByRole("button", {
        name: "Open VPN is down",
      }),
    ).toBeInTheDocument();
  });

  it("marks the header sticky when requested", () => {
    render(<DataTable {...baseProps} stickyHeader />);

    expect(
      screen.getByRole("table").querySelector("thead"),
    ).toHaveClass("sticky");
  });
});
