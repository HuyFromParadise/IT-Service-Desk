import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EmptyState, ErrorState, LoadingState } from "./states";

describe("EmptyState", () => {
  it("renders the title, message and suggested action", () => {
    render(
      <EmptyState
        title="No tickets yet"
        description="Create your first support request to get started."
        action={<a href="/employee/create-ticket">Create ticket</a>}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "No tickets yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Create your first support request to get started."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create ticket" }),
    ).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("shows an alert with a retry action", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <ErrorState
        title="Could not load tickets"
        description="The server did not respond."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not load tickets",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The server did not respond.",
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("omits the retry button when no handler is provided", () => {
    render(<ErrorState description="Access denied." />);

    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Access denied.");
  });
});

describe("LoadingState", () => {
  it("renders an accessible status with the requested number of skeletons", () => {
    const { container } = render(
      <LoadingState label="Loading tickets" rows={4} />,
    );

    expect(
      screen.getByRole("status", { name: "Loading tickets" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(4);
  });

  it("uses a default label", () => {
    render(<LoadingState />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
  });
});
