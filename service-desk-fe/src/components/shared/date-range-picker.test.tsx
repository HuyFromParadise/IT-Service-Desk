import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DateRangePicker } from "./date-range-picker";

describe("DateRangePicker", () => {
  it("emits start and end date changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DateRangePicker from="2026-12-01" to="" onChange={onChange} />);

    await user.type(screen.getByLabelText("End date"), "2026-12-31");

    expect(onChange).toHaveBeenCalledWith({
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });

  it("shows an error when the start date is after the end date", () => {
    render(
      <DateRangePicker from="2026-12-31" to="2026-12-01" onChange={vi.fn()} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Start date must be on or before end date",
    );
  });

  it("clears both dates", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateRangePicker from="2026-12-01" to="2026-12-31" onChange={onChange} />,
    );

    await user.click(screen.getByRole("button", { name: "Clear dates" }));

    expect(onChange).toHaveBeenCalledWith({ from: "", to: "" });
  });

  it("does not show clear when both dates are empty", () => {
    render(<DateRangePicker onChange={vi.fn()} />);

    expect(
      screen.queryByRole("button", { name: "Clear dates" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("alert"),
    ).not.toBeInTheDocument();
  });
});
