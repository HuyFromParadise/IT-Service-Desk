import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UserAvatar } from "./user-avatar";

describe("UserAvatar", () => {
  it("renders initials when there is no image", () => {
    render(<UserAvatar name="Ada Lovelace" />);

    expect(screen.getByText("AL")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Ada Lovelace" })).toBeInTheDocument();
  });

  it("supports a decorative mode beside an existing name", () => {
    const { container } = render(<UserAvatar name="Ada Lovelace" decorative />);

    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("falls back safely for an empty name", () => {
    render(<UserAvatar name="" />);
    expect(screen.getByText("?")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Unknown user" })).toBeInTheDocument();
  });
});
