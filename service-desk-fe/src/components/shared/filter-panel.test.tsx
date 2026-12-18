import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FilterPanel } from "./filter-panel";

const FILTERS = [
  { key: "status", label: "Status", value: "Open" },
  { key: "priority", label: "Priority", value: "High" },
];

describe("FilterPanel", () => {
  it("collapses and expands its content", async () => {
    const user = userEvent.setup();
    render(
      <FilterPanel>
        <label>
          Department
          <select aria-label="Department">
            <option>All</option>
          </select>
        </label>
      </FilterPanel>,
    );

    const toggle = screen.getByRole("button", { name: "Filters" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("combobox", { name: "Department" }),
    ).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("combobox", { name: "Department" }),
    ).toBeInTheDocument();
  });

  it("renders active-filter chips with remove actions and clear all", async () => {
    const user = userEvent.setup();
    const onRemoveFilter = vi.fn();
    const onClearAll = vi.fn();
    render(
      <FilterPanel
        defaultOpen
        activeFilters={FILTERS}
        onRemoveFilter={onRemoveFilter}
        onClearAll={onClearAll}
      >
        <div>Filter controls</div>
      </FilterPanel>,
    );

    expect(screen.getByText("Status: Open")).toBeInTheDocument();
    expect(screen.getByText("Priority: High")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Remove filter Status" }),
    );
    expect(onRemoveFilter).toHaveBeenCalledWith("status");

    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });

  it("hides chips and clear-all when no filters are active", () => {
    render(
      <FilterPanel defaultOpen>
        <div>Filter controls</div>
      </FilterPanel>,
    );

    expect(
      screen.queryByRole("button", { name: "Clear all" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Status:/)).not.toBeInTheDocument();
  });
});
