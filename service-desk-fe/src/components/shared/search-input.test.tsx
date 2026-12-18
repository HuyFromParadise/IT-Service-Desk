import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SearchInput } from "./search-input";

describe("SearchInput", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces value changes", () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(
      <SearchInput
        label="Search tickets"
        onValueChange={onValueChange}
        delay={300}
      />,
    );

    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search tickets" }),
      { target: { value: "vpn" } },
    );

    act(() => vi.advanceTimersByTime(299));
    expect(onValueChange).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("vpn");
  });

  it("clears immediately and hides the clear button when empty", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <SearchInput
        label="Search users"
        defaultValue="alice"
        onValueChange={onValueChange}
      />,
    );

    const input = screen.getByRole("searchbox", { name: "Search users" });
    await user.click(screen.getByRole("button", { name: "Clear search" }));

    expect(input).toHaveValue("");
    expect(onValueChange).toHaveBeenCalledWith("");
    expect(
      screen.queryByRole("button", { name: "Clear search" }),
    ).not.toBeInTheDocument();
  });

  it("reflects controlled value updates", () => {
    const { rerender } = render(
      <SearchInput label="Search" value="open" onValueChange={vi.fn()} />,
    );
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue(
      "open",
    );

    rerender(
      <SearchInput label="Search" value="" onValueChange={vi.fn()} />,
    );
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("");
  });
});
